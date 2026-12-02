import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { RadiologyService } from './radiology.service';

describe('RadiologyService (Pre-Scan Safety Screening & Scoped Worklist)', () => {
  const hospitalId = '11111111-1111-1111-1111-111111111111';
  const branchA = 'branch-a';

  const radiologyActor: AuthUserDto = {
    id: 'user-rad-1',
    email: 'radiology@uyirinai.com',
    firstName: 'Anand',
    lastName: 'Kumar',
    role: Role.RADIOLOGY_STAFF,
    roles: [Role.RADIOLOGY_STAFF],
    permissions: ['RADIOLOGY_ORDERS:VIEW', 'RADIOLOGY_ORDERS:UPDATE', 'RADIOLOGY_REPORTS:RELEASE'],
    hospitalId,
    branchId: branchA,
  };

  it('scopes getWorklist to actor hospital & branch and includes safetyClearedBy', async () => {
    let capturedArgs: any;
    const prismaMock = {
      radiologyOrder: {
        findMany: jest.fn(async (args) => {
          capturedArgs = args;
          return [];
        }),
      },
    } as any;

    const service = new RadiologyService(prismaMock);
    await service.getWorklist(radiologyActor);

    expect(capturedArgs.where).toMatchObject({
      hospitalId,
      branchId: branchA,
    });
    expect(capturedArgs.include).toHaveProperty('safetyClearedBy');
    expect(capturedArgs.include).toHaveProperty('releasedBy');
  });

  it('rejects safety screening when order does not exist in actor branch', async () => {
    const prismaMock = {
      radiologyOrder: {
        findFirst: jest.fn(async () => null),
      },
    } as any;

    const service = new RadiologyService(prismaMock);
    await expect(
      service.submitSafetyScreening(
        'ord-other-branch',
        {
          creatinineVerified: true,
          creatinineValue: '0.8 mg/dL',
          pregnancyCleared: true,
          pregnancyStatus: 'UPT Negative',
          mriMetalCleared: true,
        },
        radiologyActor
      )
    ).rejects.toThrow(NotFoundException);
  });

  it('requires valid branch scope on safety screening submission', async () => {
    const unscopedStaff: AuthUserDto = { ...radiologyActor, branchId: undefined };
    const service = new RadiologyService({ radiologyOrder: { findFirst: jest.fn() } } as any);

    await expect(
      service.submitSafetyScreening(
        'ord-1',
        {
          creatinineVerified: true,
          pregnancyCleared: true,
          mriMetalCleared: true,
        },
        unscopedStaff
      )
    ).rejects.toThrow(ForbiddenException);
  });

  it('persists pre-scan safety screening and transitions ORDERED to PATIENT_PREPARED', async () => {
    const updateMock = jest.fn(async (args) => ({ id: 'ord-1', ...args.data }));
    const prismaMock = {
      radiologyOrder: {
        findFirst: jest.fn(async () => ({
          id: 'ord-1',
          hospitalId,
          branchId: branchA,
          status: 'ORDERED',
        })),
        update: updateMock,
      },
    } as any;

    const service = new RadiologyService(prismaMock);
    const result = await service.submitSafetyScreening(
      'ord-1',
      {
        creatinineVerified: true,
        creatinineValue: '0.9 mg/dL (eGFR 88)',
        pregnancyCleared: true,
        pregnancyStatus: 'N/A (Male)',
        mriMetalCleared: true,
        safetyNotes: '20G IV cannula placed in right ACF',
      },
      radiologyActor
    );

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord-1' },
        data: expect.objectContaining({
          creatinineVerified: true,
          creatinineValue: '0.9 mg/dL (eGFR 88)',
          pregnancyCleared: true,
          pregnancyStatus: 'N/A (Male)',
          mriMetalCleared: true,
          safetyNotes: '20G IV cannula placed in right ACF',
          safetyClearedByUserId: radiologyActor.id,
          status: 'PATIENT_PREPARED',
        }),
      })
    );
    expect(result.safetyClearedAt).toBeInstanceOf(Date);
    expect(result.status).toBe('PATIENT_PREPARED');
  });

  it('preserves status when radiology order is already beyond PATIENT_PREPARED', async () => {
    const updateMock = jest.fn(async (args) => ({ id: 'ord-2', ...args.data }));
    const prismaMock = {
      radiologyOrder: {
        findFirst: jest.fn(async () => ({
          id: 'ord-2',
          hospitalId,
          branchId: branchA,
          status: 'REPORT_RELEASED',
        })),
        update: updateMock,
      },
    } as any;

    const service = new RadiologyService(prismaMock);
    const result = await service.submitSafetyScreening(
      'ord-2',
      {
        creatinineVerified: true,
        pregnancyCleared: true,
        mriMetalCleared: true,
      },
      radiologyActor
    );

    expect(result.status).toBe('REPORT_RELEASED');
  });
});
