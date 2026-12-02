import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { InventoryMovementType } from '@prisma/client';
import { PharmacyService } from './pharmacy.service';

describe('PharmacyService (Returns & Wastage Persistence)', () => {
  const hospitalId = '11111111-1111-1111-1111-111111111111';
  const branchA = 'branch-a';
  const branchB = 'branch-b';

  const pharmacistActor: AuthUserDto = {
    id: 'user-pharm-1',
    email: 'pharmacy@uyirinai.com',
    firstName: 'Karthik',
    lastName: 'Raja',
    role: Role.PHARMACIST,
    roles: [Role.PHARMACIST],
    permissions: ['PHARMACY_INVENTORY:VIEW', 'PHARMACY_INVENTORY:UPDATE'],
    hospitalId,
    branchId: branchA,
  };

  it('scopes getReturns to actor hospital and branch and rejects cross-branch requests', async () => {
    let capturedArgs: any;
    const prismaMock = {
      medicineReturn: {
        findMany: jest.fn(async (args) => {
          capturedArgs = args;
          return [];
        }),
      },
    } as any;

    const service = new PharmacyService(prismaMock);
    await service.getReturns(pharmacistActor);

    expect(capturedArgs.where).toEqual({
      hospitalId,
      branchId: branchA,
    });
    expect(capturedArgs.include).toHaveProperty('medicine');
    expect(capturedArgs.include).toHaveProperty('batch');
    expect(capturedArgs.include).toHaveProperty('patient');

    await expect(service.getReturns(pharmacistActor, branchB)).rejects.toThrow(ForbiddenException);
  });

  it('rejects recording return/wastage for a batch belonging to another branch', async () => {
    const prismaMock = {
      $transaction: jest.fn(async (cb) =>
        cb({
          medicineBatch: {
            findUnique: jest.fn(async () => ({
              id: 'batch-other',
              medicineId: 'med-1',
              hospitalId,
              branchId: branchB,
              quantity: 50,
              medicine: { id: 'med-1', brandName: 'Amlodipine' },
            })),
          },
        })
      ),
    } as any;

    const service = new PharmacyService(prismaMock);
    await expect(
      service.recordReturn(
        {
          medicineId: 'med-1',
          batchId: 'batch-other',
          quantity: 5,
          returnType: 'EXPIRED_WASTAGE',
          reason: 'Expired stock',
          disposition: 'BIO_WASTE_INCINERATION',
        },
        pharmacistActor
      )
    ).rejects.toThrow(ForbiddenException);
  });

  it('increments batch & medicine stock and writes PATIENT_RETURN movement when restocked', async () => {
    const batchUpdate = jest.fn(async () => ({}));
    const medUpdate = jest.fn(async () => ({}));
    const movementCreate = jest.fn(async (args) => args.data);
    let createdReturnPayload: any;

    const prismaMock = {
      $transaction: jest.fn(async (cb) =>
        cb({
          medicineBatch: {
            findUnique: jest.fn(async () => ({
              id: 'batch-1',
              medicineId: 'med-1',
              hospitalId,
              branchId: branchA,
              quantity: 20,
              medicine: { id: 'med-1', brandName: 'Pantoprazole' },
            })),
            update: batchUpdate,
          },
          patient: {
            findFirst: jest.fn(async () => ({ id: 'pat-1' })),
          },
          medicineReturn: {
            count: jest.fn(async () => 7),
            create: jest.fn(async (args) => {
              createdReturnPayload = args.data;
              return { id: 'ret-1', ...args.data };
            }),
          },
          medicine: {
            update: medUpdate,
          },
          inventoryMovement: {
            create: movementCreate,
          },
        })
      ),
    } as any;

    const service = new PharmacyService(prismaMock);
    const result = await service.recordReturn(
      {
        medicineId: 'med-1',
        batchId: 'batch-1',
        patientId: 'UHID-2026-0001',
        quantity: 4,
        returnType: 'PATIENT_RETURN',
        reason: 'Sealed blister returned unopened',
        disposition: 'RESTOCKED',
      },
      pharmacistActor
    );

    expect(createdReturnPayload.memoNumber).toMatch(/^MEMO-\d{4}-0008$/);
    expect(createdReturnPayload.patientId).toBe('pat-1');
    expect(batchUpdate).toHaveBeenCalledWith({
      where: { id: 'batch-1' },
      data: { quantity: { increment: 4 } },
    });
    expect(medUpdate).toHaveBeenCalledWith({
      where: { id: 'med-1' },
      data: { currentStock: { increment: 4 } },
    });
    expect(movementCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          hospitalId,
          branchId: branchA,
          batchId: 'batch-1',
          medicineId: 'med-1',
          movementType: InventoryMovementType.PATIENT_RETURN,
          quantityDelta: 4,
          idempotencyKey: 'RET-ret-1',
          performedByUserId: pharmacistActor.id,
        }),
      })
    );
    expect(result.id).toBe('ret-1');
  });

  it('decrements batch & medicine stock and writes WASTAGE_DISPOSAL movement for expired wastage', async () => {
    const batchUpdate = jest.fn(async () => ({}));
    const medUpdate = jest.fn(async () => ({}));
    const movementCreate = jest.fn(async (args) => args.data);

    const prismaMock = {
      $transaction: jest.fn(async (cb) =>
        cb({
          medicineBatch: {
            findUnique: jest.fn(async () => ({
              id: 'batch-2',
              medicineId: 'med-2',
              hospitalId,
              branchId: branchA,
              quantity: 30,
              medicine: { id: 'med-2', brandName: 'Ceftriaxone' },
            })),
            update: batchUpdate,
          },
          medicineReturn: {
            count: jest.fn(async () => 0),
            create: jest.fn(async (args) => ({ id: 'ret-2', ...args.data })),
          },
          medicine: {
            update: medUpdate,
          },
          inventoryMovement: {
            create: movementCreate,
          },
        })
      ),
    } as any;

    const service = new PharmacyService(prismaMock);
    await service.recordReturn(
      {
        medicineId: 'med-2',
        batchId: 'batch-2',
        quantity: 6,
        returnType: 'EXPIRED_WASTAGE',
        reason: 'Expired batch removed from active shelf',
        disposition: 'BIO_WASTE_INCINERATION',
      },
      pharmacistActor
    );

    expect(batchUpdate).toHaveBeenCalledWith({
      where: { id: 'batch-2' },
      data: { quantity: { increment: -6 } },
    });
    expect(medUpdate).toHaveBeenCalledWith({
      where: { id: 'med-2' },
      data: { currentStock: { increment: -6 } },
    });
    expect(movementCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          movementType: InventoryMovementType.WASTAGE_DISPOSAL,
          quantityDelta: -6,
        }),
      })
    );
  });

  it('rejects restocking expired or damaged stock', async () => {
    const service = new PharmacyService({} as any);
    await expect(
      service.recordReturn(
        {
          medicineId: 'med-1',
          batchId: 'batch-1',
          quantity: 2,
          returnType: 'DAMAGED_DISPOSAL',
          reason: 'Broken ampoule',
          disposition: 'RESTOCKED',
        },
        pharmacistActor
      )
    ).rejects.toThrow(BadRequestException);
  });
});
