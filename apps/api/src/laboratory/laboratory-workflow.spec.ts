import { ConflictException, ForbiddenException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { DoctorsService } from '../doctors/doctors.service';
import { PatientsService } from '../patients/patients.service';
import { UsersService } from '../users/users.service';
import { LaboratoryService } from './laboratory.service';

function createStatefulLabDb() {
  const hospital = { id: 'hosp-1', name: 'Uyirinai Multispeciality Hospital' };
  const branch = {
    id: 'branch-1',
    hospitalId: hospital.id,
    name: 'Main Branch',
    address: '10 Health Rd',
    city: 'Chennai',
    state: 'TN',
    phone: '9876543210',
  };

  const patient = {
    id: 'pat-1',
    userId: 'user-pat-1',
    uhid: 'UHID-5001',
    firstName: 'Ananya',
    lastName: 'Krishnan',
    gender: 'FEMALE',
    dateOfBirth: new Date('1992-05-10T00:00:00Z'),
    bloodGroup: 'O_POSITIVE',
    allergies: [],
    medicalHistoryNotes: null,
    hospitalId: hospital.id,
    deletedAt: null,
    hospital: { name: hospital.name },
    registrationBranch: { name: branch.name },
  };

  const doctor = {
    id: 'doc-1',
    hospitalId: hospital.id,
    branchId: branch.id,
    departmentId: 'dept-1',
    employee: { userId: 'user-doc-1', user: { firstName: 'Karthik', lastName: 'Subramanian' } },
  };

  const users = new Map<string, any>([
    [
      'user-doc-1',
      {
        id: 'user-doc-1',
        hospitalId: hospital.id,
        branchId: branch.id,
        firstName: 'Karthik',
        lastName: 'Subramanian',
        email: 'doctor@test.local',
        phone: null,
        avatarUrl: null,
        deletedAt: null,
        hospital,
        branch,
        employee: null,
      },
    ],
    [
      'user-lab-1',
      {
        id: 'user-lab-1',
        hospitalId: hospital.id,
        branchId: branch.id,
        firstName: 'Vasudevan',
        lastName: 'Pathologist',
        email: 'lab@test.local',
        phone: '+91 98765 00011',
        avatarUrl: null,
        deletedAt: null,
        hospital,
        branch,
        employee: {
          employeeCode: 'LAB-011',
          designation: 'Senior Lab Technician',
          department: { id: 'dept-lab', name: 'Pathology & Biochemistry', code: 'LAB' },
          branch,
        },
      },
    ],
    ['user-pat-1', { id: 'user-pat-1', firstName: 'Ananya', lastName: 'Krishnan' }],
  ]);

  const tests = [
    {
      id: 'test-cbc',
      testCode: 'CBC-01',
      name: 'Complete Blood Count (CBC)',
      category: 'Hematology',
      sampleType: 'Whole Blood',
      price: 350,
      tatHours: 6,
      isActive: true,
      parameters: [
        {
          id: 'param-hb',
          labTestId: 'test-cbc',
          parameterName: 'Hemoglobin',
          unit: 'g/dL',
          referenceLow: 12.0,
          referenceHigh: 15.5,
          criticalLow: 7.0,
          criticalHigh: 20.0,
          normalRangeStr: '12.0 - 15.5',
        },
      ],
    },
    {
      id: 'test-lipid',
      testCode: 'LIPID-01',
      name: 'Lipid Profile',
      category: 'Biochemistry',
      sampleType: 'Serum',
      price: 600,
      tatHours: 12,
      isActive: true,
      parameters: [
        {
          id: 'param-chol',
          labTestId: 'test-lipid',
          parameterName: 'Total Cholesterol',
          unit: 'mg/dL',
          referenceLow: 120,
          referenceHigh: 200,
          criticalLow: null,
          criticalHigh: null,
          normalRangeStr: '< 200',
        },
      ],
    },
  ];

  const paramsList = tests.flatMap((t) => t.parameters);
  const labOrders: any[] = [];
  const labResults: any[] = [];
  const notifications: any[] = [];
  const auditLogs: any[] = [];

  let orderSeq = 1;
  let resultSeq = 1;
  let auditSeq = 1;
  let notifSeq = 1;

  const hydrateOrder = (o: any) => ({
    ...o,
    patient,
    doctor,
    branch,
    releasedBy: o.releasedByUserId ? users.get(o.releasedByUserId) || null : null,
    orderItems: (o.orderItemTestIds || []).map((tid: string, i: number) => ({
      id: `oi-${o.id}-${i}`,
      labOrderId: o.id,
      labTestId: tid,
      labTest: tests.find((t) => t.id === tid),
    })),
    results: labResults
      .filter((r) => r.labOrderId === o.id)
      .map((r) => ({
        ...r,
        parameter: paramsList.find((p) => p.id === r.parameterId),
      })),
  });

  const db: any = {
    $transaction: async (cb: (tx: any) => any) => cb(db),
    doctor: {
      findFirst: async ({ where }: any) => (where?.id === doctor.id ? doctor : null),
      findUniqueOrThrow: async ({ where }: any) => {
        if (where?.id !== doctor.id) throw new Error('Doctor not found');
        return doctor;
      },
    },
    patient: {
      findFirst: async ({ where }: any) => (where?.id === patient.id ? patient : null),
    },
    labTest: {
      findMany: async ({ where }: any) =>
        tests.filter((t) => (!where?.id?.in || where.id.in.includes(t.id)) && (where?.isActive === undefined || t.isActive === where.isActive)),
    },
    testParameter: {
      findMany: async ({ where }: any) =>
        paramsList.filter((p) => !where?.id?.in || where.id.in.includes(p.id)),
    },
    labOrder: {
      count: async () => labOrders.length,
      findFirst: async () => (labOrders.length ? hydrateOrder(labOrders[labOrders.length - 1]) : null),
      findUnique: async ({ where }: any) => {
        const found = labOrders.find((o) => o.id === where?.id);
        return found ? hydrateOrder(found) : null;
      },
      findUniqueOrThrow: async ({ where }: any) => {
        const found = labOrders.find((o) => o.id === where?.id);
        if (!found) throw new Error('Order not found');
        return hydrateOrder(found);
      },
      findMany: async ({ where }: any = {}) =>
        labOrders
          .filter((o) => {
            if (where?.hospitalId && o.hospitalId !== where.hospitalId) return false;
            if (where?.branchId && o.branchId !== where.branchId) return false;
            if (where?.patientId && o.patientId !== where.patientId) return false;
            if (where?.doctorId && o.doctorId !== where.doctorId) return false;
            if (where?.status?.notIn && where.status.notIn.includes(o.status)) return false;
            if (typeof where?.status === 'string' && o.status !== where.status) return false;
            if (where?.reportReleasedAt === null && o.reportReleasedAt !== null) return false;
            if (where?.reportReleasedAt?.not === null && o.reportReleasedAt === null) return false;
            return true;
          })
          .map(hydrateOrder),
      create: async ({ data }: any) => {
        const row = {
          id: `lab-ord-${orderSeq++}`,
          createdAt: new Date('2026-11-30T07:00:00Z'),
          sampleCollectedAt: null,
          reportReleasedAt: null,
          releasedByUserId: null,
          ...data,
          orderItemTestIds: (data.orderItems?.create || []).map((i: any) => i.labTestId),
        };
        delete row.orderItems;
        labOrders.push(row);
        return hydrateOrder(row);
      },
      update: async ({ where, data }: any) => {
        const row = labOrders.find((o) => o.id === where?.id);
        if (!row) throw new Error('Order not found');
        Object.assign(row, data);
        return hydrateOrder(row);
      },
      updateMany: async ({ where, data }: any) => {
        const matched = labOrders.filter(
          (o) =>
            (!where?.id || o.id === where.id) &&
            (where?.reportReleasedAt === null ? o.reportReleasedAt === null : true),
        );
        for (const o of matched) Object.assign(o, data);
        return { count: matched.length };
      },
    },
    labResult: {
      deleteMany: async ({ where }: any) => {
        for (let i = labResults.length - 1; i >= 0; i--) {
          if (labResults[i].labOrderId === where?.labOrderId) labResults.splice(i, 1);
        }
        return { count: 1 };
      },
      create: async ({ data }: any) => {
        const r = { id: `res-${resultSeq++}`, enteredAt: new Date(), ...data };
        labResults.push(r);
        return r;
      },
      findMany: async ({ where }: any) => {
        const orderMatch = where?.labOrder;
        return labResults
          .filter((r) => {
            const ord = labOrders.find((o) => o.id === r.labOrderId);
            if (!ord) return false;
            if (orderMatch?.id?.in && !orderMatch.id.in.includes(ord.id)) return false;
            if (orderMatch?.status && ord.status !== orderMatch.status) return false;
            if (orderMatch?.reportReleasedAt?.not === null && ord.reportReleasedAt === null) return false;
            return true;
          })
          .map((r) => ({ ...r, parameter: paramsList.find((p) => p.id === r.parameterId) }));
      },
    },
    user: {
      findMany: async () => [{ id: 'user-lab-1' }],
      findFirst: async ({ where }: any) => {
        const u = users.get(where?.id);
        if (!u || (where?.hospitalId && u.hospitalId !== where.hospitalId) || u.deletedAt) return null;
        return u;
      },
      update: async ({ where, data }: any) => {
        const u = users.get(where?.id);
        if (!u) throw new Error('User not found');
        Object.assign(u, data);
        return u;
      },
    },
    consultation: { findMany: async () => [] },
    prescription: { findMany: async () => [] },
    radiologyOrder: { findMany: async () => [] },
    vitalsRecord: { findMany: async () => [] },
    admission: { findMany: async () => [] },
    appointment: { findMany: async () => [] },
    medicalRecord: { findMany: async () => [] },
    invoice: { findMany: async () => [] },
    notification: {
      create: async ({ data }: any) => {
        const n = { id: `n-${notifSeq++}`, createdAt: new Date(), ...data };
        notifications.push(n);
        return n;
      },
      createMany: async ({ data }: any) => {
        for (const d of data) notifications.push({ id: `n-${notifSeq++}`, createdAt: new Date(), ...d });
        return { count: data.length };
      },
    },
    auditLog: {
      findMany: async ({ where }: any) =>
        auditLogs.filter((l) => {
          if (where?.resource && l.resource !== where.resource) return false;
          if (where?.action && typeof where.action === 'string' && l.action !== where.action) return false;
          if (where?.action?.in && !where.action.in.includes(l.action)) return false;
          if (where?.resourceId?.in && !where.resourceId.in.includes(l.resourceId)) return false;
          return true;
        }),
      create: async ({ data }: any) => {
        const nextId = data.id || `audit-${auditSeq++}`;
        if (auditLogs.some((l) => l.id === nextId)) {
          throw new Error(`Unique constraint failed on AuditLog.id (${nextId})`);
        }
        const l = { ...data, id: nextId, createdAt: new Date() };
        auditLogs.push(l);
        return l;
      },
    },
  };

  return { db: db as PrismaService, notifications, auditLogs, labOrders };
}

describe('Doctor <-> Laboratory <-> Patient Report Workflow', () => {
  const doctorActor = {
    id: 'user-doc-1',
    email: 'doctor@test.local',
    role: Role.DOCTOR,
    hospitalId: 'hosp-1',
    branchId: 'branch-1',
    departmentId: 'dept-1',
    doctorProfileId: 'doc-1',
    permissions: ['PATIENTS:VIEW', 'LAB_ORDERS:VIEW', 'LAB_ORDERS:CREATE', 'LAB_RESULTS:VIEW'],
  } as unknown as AuthUserDto;

  const labActor = {
    id: 'user-lab-1',
    email: 'lab@test.local',
    role: Role.LAB_TECHNICIAN,
    hospitalId: 'hosp-1',
    branchId: 'branch-1',
    permissions: ['PATIENTS:VIEW', 'LAB_ORDERS:VIEW', 'LAB_ORDERS:UPDATE', 'LAB_RESULTS:VIEW', 'LAB_RESULTS:CREATE', 'LAB_RESULTS:RELEASE'],
  } as unknown as AuthUserDto;

  const patientActor = {
    id: 'user-pat-1',
    email: 'patient@test.local',
    role: Role.PATIENT,
    hospitalId: 'hosp-1',
    patientProfileId: 'pat-1',
    permissions: ['PATIENTS:VIEW', 'LAB_RESULTS:VIEW'],
  } as unknown as AuthUserDto;

  it('orders multi-test lab panels as Doctor, blocks doctor self-verification, and synchronizes verified/amended reports to Doctor EHR and Patient Portal', async () => {
    const { db, notifications } = createStatefulLabDb();
    const labService = new LaboratoryService(db);
    const doctorsService = new DoctorsService(db);
    const patientsService = new PatientsService(db);

    const catalogue = await labService.getCatalogue();
    expect(catalogue).toHaveLength(2);

    // 1. Doctor orders CBC + Lipid Profile with STAT priority
    const createdOrder = await labService.createOrder(
      {
        patientId: 'pat-1',
        testIds: ['test-cbc', 'test-lipid'],
        priority: 'STAT',
        clinicalNotes: 'Pre-op screening & chest discomfort',
      },
      doctorActor,
    );
    expect(createdOrder.status).toBe('ORDERED');
    expect(createdOrder.priority).toBe('STAT_EMERGENCY');
    expect(createdOrder.orderItems).toHaveLength(2);
    expect(notifications.some((n) => n.userId === 'user-lab-1')).toBe(true);

    // Lab cannot publish before entering results
    await expect(labService.releaseReport(createdOrder.id, 'user-lab-1', labActor)).rejects.toBeInstanceOf(
      ConflictException,
    );

    // 2. Doctor sees pending order in Patient EHR and Lab Worklist without unreleased results
    const preHistory = await doctorsService.patientHistory(doctorActor, 'pat-1');
    expect(preHistory.pendingLabs).toHaveLength(1);
    expect(preHistory.labs).toHaveLength(0);

    const labWorklist = await labService.getWorklist(labActor);
    expect(labWorklist.some((o) => o.id === createdOrder.id && o.status === 'ORDERED')).toBe(true);

    // 3. Lab Technician collects sample
    const collected = await labService.collectSample(createdOrder.id, 'BAR-9901', labActor);
    expect(collected.status).toBe('COLLECTED');
    expect(collected.barcode).toBe('BAR-9901');

    // 4. Lab Technician enters values -> AWAITING_VERIFICATION (auto-detects abnormal cholesterol > 200)
    const entered = await labService.enterResults(
      {
        orderId: createdOrder.id,
        results: [
          { testParameterId: 'param-hb', measuredValue: '13.8', unit: '', referenceRange: '', isAbnormal: false, isCritical: false },
          { testParameterId: 'param-chol', measuredValue: '245', unit: '', referenceRange: '', isAbnormal: false, isCritical: false },
        ],
        technicianNotes: 'Run validated on analyzer A2',
      },
      labActor,
    );
    expect(entered.status).toBe('AWAITING_VERIFICATION');
    expect(entered.results.find((r: any) => r.parameterId === 'param-chol')?.isAbnormal).toBe(true);
    expect(entered.results.find((r: any) => r.parameterId === 'param-hb')?.unit).toBe('g/dL');

    // 5. Doctor CANNOT verify or publish laboratory reports (RBAC / authority boundary)
    await expect(labService.verifyReport(createdOrder.id, true, 'Attempt', doctorActor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(labService.releaseReport(createdOrder.id, 'user-doc-1', doctorActor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    // Doctor still cannot see results prior to release
    const preReleaseList = await labService.getWorklist(doctorActor);
    expect(preReleaseList[0].results).toEqual([]);

    // 6. Pathologist can reject verification and then approve -> verify -> publish
    const rejected = await labService.verifyReport(createdOrder.id, false, 'Verify dilution factor', labActor);
    expect(rejected.status).toBe('VERIFICATION_REJECTED');

    const verified = await labService.verifyReport(createdOrder.id, true, 'Repeat confirmed', labActor);
    expect(verified.status).toBe('VERIFIED');

    const published = await labService.releaseReport(createdOrder.id, 'user-lab-1', labActor);
    expect(published.status).toBe('COMPLETED');
    expect(published.workflowStatus).toBe('PUBLISHED');
    expect(published.reportReleasedAt).toBeTruthy();

    // Notifications emitted to BOTH Doctor and Patient
    expect(notifications.some((n) => n.userId === 'user-doc-1')).toBe(true);
    expect(notifications.some((n) => n.userId === 'user-pat-1')).toBe(true);

    // 7. Doctor EHR immediately receives verified Lab Report with reference ranges & abnormal flag
    const postHistory = await doctorsService.patientHistory(doctorActor, 'pat-1');
    expect(postHistory.pendingLabs).toHaveLength(0);
    expect(postHistory.labs).toHaveLength(1);
    expect((postHistory.labs[0] as any).workflowStatus).toBe('PUBLISHED');
    expect(postHistory.labs[0].results).toHaveLength(2);

    // Patient Portal sees released lab results
    const portal = await patientsService.portal(patientActor);
    expect(portal.labOrders).toHaveLength(1);
    expect(portal.labOrders[0].results).toHaveLength(2);

    // 8. Report amendment updates workflowStatus to REPORT_AMENDED
    const amended = await labService.amendReport(createdOrder.id, { reason: 'Corrected comment addendum' }, labActor);
    expect(amended.workflowStatus).toBe('REPORT_AMENDED');

    const amendedHistory = await doctorsService.patientHistory(doctorActor, 'pat-1');
    expect((amendedHistory.labs[0] as any).workflowStatus).toBe('REPORT_AMENDED');

    // Lab technician received workflow event notifications
    const labTitles = notifications.filter((n) => n.userId === 'user-lab-1').map((n) => n.title);
    expect(labTitles.some((t) => t.includes('STAT'))).toBe(true);
    expect(labTitles.some((t) => t.includes('Awaiting Verification'))).toBe(true);
    expect(labTitles.some((t) => t.includes('Returned for Correction'))).toBe(true);
    expect(labTitles.some((t) => t.includes('Approved'))).toBe(true);
  });

  it('allows consecutive Doctor lab orders without AuditLog ID collision and persists Lab Technician self-profile updates', async () => {
    const { db, auditLogs, notifications } = createStatefulLabDb();
    const labService = new LaboratoryService(db);
    const usersService = new UsersService(db);

    const first = await labService.createOrder(
      { patientId: 'pat-1', testIds: ['test-cbc'], priority: 'ROUTINE', clinicalNotes: 'Baseline CBC' },
      doctorActor,
    );
    const second = await labService.createOrder(
      { patientId: 'pat-1', testIds: ['test-lipid'], priority: 'URGENT', clinicalNotes: 'Follow-up lipids' },
      doctorActor,
    );

    expect(first.orderNumber).not.toBe(second.orderNumber);
    expect(auditLogs).toHaveLength(2);
    expect(auditLogs[0].id).not.toBe(auditLogs[1].id);
    expect(notifications.some((n) => n.userId === 'user-lab-1' && n.title.includes('Sample Collection'))).toBe(true);

    const profile = await usersService.getSelfProfile(labActor);
    expect(profile.employee?.employeeCode).toBe('LAB-011');

    const updatedProfile = await usersService.updateSelfProfile(labActor, {
      firstName: 'Vasudevan',
      lastName: 'Rao',
      phone: '+91 98765 99999',
      email: 'vasudevan.lab@test.local',
    });
    expect(updatedProfile.lastName).toBe('Rao');
    expect(updatedProfile.phone).toBe('+91 98765 99999');

    const updatedPhoto = await usersService.updateSelfPhoto(labActor, 'data:image/jpeg;base64,AAAA');
    expect(updatedPhoto.avatarUrl).toBe('data:image/jpeg;base64,AAAA');
  });
});
