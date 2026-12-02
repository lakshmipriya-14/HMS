import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { WardsService } from './wards.service';

describe('WardsService - 4-Way IPD Discharge Clearance', () => {
  const hospitalId = 'hosp-uyirinai-01';
  const branchId = 'branch-chn-01';

  const makeActor = (overrides: Record<string, any> = {}) =>
    ({
      id: 'user-staff-01',
      email: 'billing@uyirinai.org',
      firstName: 'Priya',
      lastName: 'Sundaram',
      role: 'BILLING_STAFF',
      hospitalId,
      branchId,
      assignedBranchIds: [branchId],
      ...overrides,
    }) as any;

  const createStatefulPrismaMock = () => {
    const admissionState: Record<string, any> = {
      id: 'adm-001',
      admissionNumber: 'IP-2026-0001',
      status: 'DISCHARGE_PLANNED',
      hospitalId,
      branchId,
      admittedAt: new Date('2026-11-20T08:00:00Z'),
      dischargedAt: null,
      dischargeSummary: null,
      pharmacyCleared: false,
      pharmacyClearedAt: null,
      pharmacyClearedBy: null,
      labCleared: false,
      labClearedAt: null,
      labClearedBy: null,
      nursingCleared: false,
      nursingClearedAt: null,
      nursingClearedBy: null,
      billingCleared: false,
      billingClearedAt: null,
      billingClearedBy: null,
      gatePassNumber: null,
      patient: {
        id: 'pat-001',
        uhid: 'UHID-2026-00101',
        firstName: 'Karthik',
        lastName: 'Subramanian',
        phone: '+91-9840011223',
      },
      ward: {
        id: 'ward-icu-01',
        name: 'Cardiac ICU',
        code: 'CICU',
        type: 'ICU',
      },
      bed: {
        id: 'bed-101',
        bedNumber: 'CICU-01',
        roomNumber: '201',
      },
      admittingDoctor: {
        id: 'doc-001',
        name: 'Dr. Aravind Narayanan',
        specialty: 'Cardiology',
      },
      invoices: [
        {
          id: 'inv-001',
          invoiceNumber: 'INV-2026-091',
          totalAmount: 45000,
          paidAmount: 30000,
          status: 'PARTIALLY_PAID',
          items: [{ id: 'item-1', description: 'ICU Charges', amount: 45000 }],
          payments: [{ id: 'pay-1', amount: 30000, method: 'UPI' }],
          claims: [{ id: 'clm-1', status: 'APPROVED', approvedAmount: 10000 }],
        },
      ],
    };

    const auditLogs: any[] = [];

    const prisma = {
      admission: {
        findUnique: jest.fn(async ({ where }: any) => {
          if (where.id !== admissionState.id) return null;
          return { ...admissionState };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          if (where.id !== admissionState.id) {
            throw new Error('Admission not found');
          }
          Object.assign(admissionState, data);
          return { ...admissionState };
        }),
      },
      auditLog: {
        create: jest.fn(async ({ data }: any) => {
          auditLogs.push(data);
          return data;
        }),
      },
      __state: admissionState,
      __auditLogs: auditLogs,
    };

    return prisma;
  };

  it('returns admission clearance status with financial summary on getClearance', async () => {
    const prisma = createStatefulPrismaMock();
    const service = new WardsService(prisma as any);

    const res = await service.getClearance('adm-001', makeActor());

    expect(res.admissionId).toBe('adm-001');
    expect(res.admissionNumber).toBe('IP-2026-0001');
    expect(res.financialSummary).toEqual({
      totalBilled: 45000,
      paidAmount: 30000,
      insuranceApproved: 10000,
      balance: 15000,
      invoiceCount: 1,
    });
    expect(res.pharmacyCleared).toBe(false);
    expect(res.labCleared).toBe(false);
    expect(res.nursingCleared).toBe(false);
    expect(res.billingCleared).toBe(false);
    expect(res.gatePassNumber).toBeNull();
    expect(res.allCleared).toBe(false);
  });

  it('persists all 4 department sign-offs and auto-generates GP-YYYY-XXXX gate pass when all 4 clear', async () => {
    const prisma = createStatefulPrismaMock();
    const service = new WardsService(prisma as any);

    const pharm = await service.updateClearance(
      'adm-001',
      { department: 'PHARMACY', cleared: true },
      makeActor({ role: 'PHARMACIST', firstName: 'Meenakshi', lastName: 'R' }),
    );
    expect(pharm.pharmacyCleared).toBe(true);
    expect(pharm.pharmacyClearedBy).toBe('Meenakshi R');
    expect(pharm.gatePassNumber).toBeNull();
    expect(pharm.allCleared).toBe(false);

    const lab = await service.updateClearance(
      'adm-001',
      { department: 'LAB', cleared: true },
      makeActor({ role: 'LAB_TECHNICIAN', firstName: 'Suresh', lastName: 'K' }),
    );
    expect(lab.labCleared).toBe(true);
    expect(lab.gatePassNumber).toBeNull();

    const nursing = await service.updateClearance(
      'adm-001',
      { department: 'NURSING', cleared: true },
      makeActor({ role: 'NURSE', firstName: 'Lakshmi', lastName: 'V' }),
    );
    expect(nursing.nursingCleared).toBe(true);
    expect(nursing.gatePassNumber).toBeNull();

    const billing = await service.updateClearance(
      'adm-001',
      { department: 'BILLING', cleared: true },
      makeActor({ role: 'BILLING_STAFF', firstName: 'Priya', lastName: 'Sundaram' }),
    );
    expect(billing.billingCleared).toBe(true);
    expect(billing.allCleared).toBe(true);
    expect(billing.gatePassNumber).toMatch(/^GP-\d{4}-[A-Z0-9]{4}$/);
    expect(prisma.__auditLogs).toHaveLength(4);
  });

  it('clears gatePassNumber if any department revokes clearance', async () => {
    const prisma = createStatefulPrismaMock();
    const service = new WardsService(prisma as any);
    const actor = makeActor({ role: 'HOSPITAL_ADMIN', firstName: 'Admin', lastName: 'User' });

    await service.updateClearance('adm-001', { department: 'PHARMACY', cleared: true }, actor);
    await service.updateClearance('adm-001', { department: 'LAB', cleared: true }, actor);
    await service.updateClearance('adm-001', { department: 'NURSING', cleared: true }, actor);
    const allDone = await service.updateClearance('adm-001', { department: 'BILLING', cleared: true }, actor);
    expect(allDone.gatePassNumber).toMatch(/^GP-\d{4}-[A-Z0-9]{4}$/);

    const revoked = await service.updateClearance('adm-001', { department: 'PHARMACY', cleared: false }, actor);
    expect(revoked.pharmacyCleared).toBe(false);
    expect(revoked.pharmacyClearedAt).toBeNull();
    expect(revoked.allCleared).toBe(false);
    expect(revoked.gatePassNumber).toBeNull();
  });

  it('rejects invalid departments, missing admissions, and cross-branch/hospital access', async () => {
    const prisma = createStatefulPrismaMock();
    const service = new WardsService(prisma as any);

    await expect(service.getClearance('missing-adm', makeActor())).rejects.toThrow(NotFoundException);

    await expect(
      service.updateClearance('adm-001', { department: 'RADIOLOGY' as any, cleared: true }, makeActor()),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.getClearance('adm-001', makeActor({ hospitalId: 'other-hosp' })),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.updateClearance(
        'adm-001',
        { department: 'BILLING', cleared: true },
        makeActor({ branchId: 'other-branch', assignedBranchIds: ['other-branch'] }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
