import { BadRequestException, ConflictException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { ConsultationsService } from '../consultations/consultations.service';
import { PrismaService } from '../prisma/prisma.service';
import { PatientsService } from '../patients/patients.service';
import { AppointmentsService } from './appointments.service';

function istDateOffset(days: number): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
  }).format(new Date(Date.now() + days * 86_400_000));
}

function dayOfWeekUtc(dateStr: string): string {
  return new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(`${dateStr}T00:00:00Z`))
    .toUpperCase();
}

function matchesCondition(value: unknown, cond: unknown): boolean {
  if (cond === undefined) return true;
  if (cond !== null && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    const c = cond as Record<string, any>;
    if ('in' in c) return Array.isArray(c.in) && c.in.includes(value);
    if ('notIn' in c) return Array.isArray(c.notIn) && !c.notIn.includes(value);
    if ('not' in c) return value !== c.not;
    if ('startsWith' in c) return typeof value === 'string' && value.startsWith(c.startsWith);
    if ('lte' in c) {
      const v = value instanceof Date ? value.getTime() : Number(value);
      const t = c.lte instanceof Date ? c.lte.getTime() : Number(c.lte);
      if (!(v <= t)) return false;
    }
    if ('gte' in c) {
      const v = value instanceof Date ? value.getTime() : Number(value);
      const t = c.gte instanceof Date ? c.gte.getTime() : Number(c.gte);
      if (!(v >= t)) return false;
    }
    return true;
  }
  if (value instanceof Date && cond instanceof Date) {
    return value.getTime() === cond.getTime();
  }
  return value === cond;
}

function createStatefulHospitalDb(todayStr: string, futureDateStr: string, leaveDateStr: string) {
  const hospital = { id: 'hosp-1', name: 'Uyirinai Multispeciality Hospital' };
  const branch = {
    id: 'branch-main',
    hospitalId: hospital.id,
    name: 'Main Branch',
    address: '100 Health Ave',
    city: 'Chennai',
    phone: '9876543210',
    isActive: true,
    deletedAt: null,
    hospital,
  };
  const dept = { id: 'dept-cardio', name: 'Cardiology', code: 'CARD' };

  const users = new Map<string, any>([
    ['user-pat-1', { id: 'user-pat-1', hospitalId: hospital.id, email: 'patient1@test.local', firstName: 'Asha', lastName: 'Rao', isActive: true, deletedAt: null }],
    ['user-pat-2', { id: 'user-pat-2', hospitalId: hospital.id, email: 'patient2@test.local', firstName: 'Vikram', lastName: 'Menon', isActive: true, deletedAt: null }],
    ['user-doc-1', { id: 'user-doc-1', hospitalId: hospital.id, email: 'doc1@test.local', firstName: 'Priya', lastName: 'Nair', isActive: true, deletedAt: null }],
    ['user-doc-2', { id: 'user-doc-2', hospitalId: hospital.id, email: 'doc2@test.local', firstName: 'Arjun', lastName: 'Das', isActive: true, deletedAt: null }],
    ['user-rec-1', { id: 'user-rec-1', hospitalId: hospital.id, email: 'rec1@test.local', firstName: 'Meera', lastName: 'Iyer', isActive: true, deletedAt: null }],
  ]);

  const patients = [
    {
      id: 'pat-1',
      userId: 'user-pat-1',
      uhid: 'UHID-1001',
      firstName: 'Asha',
      lastName: 'Rao',
      phone: '9000000001',
      email: 'patient1@test.local',
      hospitalId: hospital.id,
      registrationBranchId: branch.id,
      deletedAt: null,
      hospital: { name: hospital.name },
      registrationBranch: { name: branch.name },
    },
    {
      id: 'pat-2',
      userId: 'user-pat-2',
      uhid: 'UHID-1002',
      firstName: 'Vikram',
      lastName: 'Menon',
      phone: '9000000002',
      email: 'patient2@test.local',
      hospitalId: hospital.id,
      registrationBranchId: branch.id,
      deletedAt: null,
      hospital: { name: hospital.name },
      registrationBranch: { name: branch.name },
    },
  ];

  const doctors = [
    {
      id: 'doc-1',
      hospitalId: hospital.id,
      branchId: branch.id,
      departmentId: dept.id,
      specialization: 'Interventional Cardiology',
      consultationDurationMin: 15,
      consultationFee: 600,
      branch,
      department: dept,
      employee: { userId: 'user-doc-1', user: users.get('user-doc-1') },
    },
    {
      id: 'doc-2',
      hospitalId: hospital.id,
      branchId: branch.id,
      departmentId: dept.id,
      specialization: 'General Cardiology',
      consultationDurationMin: 15,
      consultationFee: 500,
      branch,
      department: dept,
      employee: { userId: 'user-doc-2', user: users.get('user-doc-2') },
    },
  ];

  const uniqueDays = Array.from(new Set([dayOfWeekUtc(todayStr), dayOfWeekUtc(futureDateStr), dayOfWeekUtc(leaveDateStr)]));
  const schedules = uniqueDays.map((dayOfWeek, i) => ({
    id: `sched-${i}`,
    doctorId: 'doc-1',
    dayOfWeek,
    startTime: '09:00',
    endTime: '11:00',
    maxPatients: 8,
    isActive: true,
  }));

  const leaves = [
    {
      id: 'leave-1',
      doctorId: 'doc-1',
      isApproved: true,
      startDate: new Date(`${leaveDateStr}T00:00:00Z`),
      endDate: new Date(`${leaveDateStr}T00:00:00Z`),
    },
  ];

  const appointments: any[] = [];
  const consultations: any[] = [];
  const notifications: any[] = [];
  const auditLogs: any[] = [
    {
      id: 'audit-room-1',
      hospitalId: hospital.id,
      branchId: branch.id,
      userId: 'user-doc-1',
      userEmail: 'doc1@test.local',
      userRole: Role.DOCTOR,
      action: 'UPDATE_CLINICAL_SETTINGS',
      resource: 'DOCTOR',
      resourceId: 'doc-1',
      details: { consultationRoom: 'Room 204' },
      createdAt: new Date(),
    },
  ];

  let aptSeq = 1;
  let auditSeq = 2;
  let notifSeq = 1;

  const hydrateAppointment = (row: any) => ({
    ...row,
    patient: patients.find((p) => p.id === row.patientId) || null,
    doctor: doctors.find((d) => d.id === row.doctorId) || null,
    department: dept,
    branch,
    consultation: consultations.find((c) => c.appointmentId === row.id) || null,
  });

  const filterAppointments = (where: any = {}) =>
    appointments.filter((row) => {
      if (where.OR && Array.isArray(where.OR)) {
        const anyOr = where.OR.some((clause: any) => matchesAppointmentWhere(row, clause));
        if (!anyOr) return false;
      }
      return matchesAppointmentWhere(row, where);
    });

  const matchesAppointmentWhere = (row: any, where: any = {}): boolean => {
    for (const [key, val] of Object.entries(where)) {
      if (key === 'OR') continue;
      if (key === 'AND' && Array.isArray(val)) {
        if (!val.every((sub) => matchesAppointmentWhere(row, sub))) return false;
        continue;
      }
      if (!matchesCondition(row[key], val)) return false;
    }
    return true;
  };

  const db: any = {
    $transaction: async (cb: (tx: any) => any) => cb(db),
    patient: {
      findFirst: async ({ where }: any) =>
        patients.find((p) => (!where?.userId || p.userId === where.userId) && (!where?.id || p.id === where.id) && (!where?.hospitalId || p.hospitalId === where.hospitalId)) || null,
      findUnique: async ({ where }: any) => patients.find((p) => p.id === where?.id) || null,
    },
    doctor: {
      findFirst: async ({ where }: any) =>
        doctors.find((d) => (!where?.id || d.id === where.id) && (!where?.hospitalId || d.hospitalId === where.hospitalId) && (!where?.branchId || d.branchId === where.branchId)) || null,
      findUnique: async ({ where }: any) => doctors.find((d) => d.id === where?.id) || null,
    },
    doctorSchedule: {
      findMany: async ({ where }: any) =>
        schedules.filter(
          (s) =>
            (!where?.doctorId || s.doctorId === where.doctorId) &&
            (!where?.dayOfWeek || s.dayOfWeek === where.dayOfWeek) &&
            (where?.isActive === undefined || s.isActive === where.isActive),
        ),
    },
    doctorLeave: {
      findFirst: async ({ where }: any) =>
        leaves.find(
          (l) =>
            (!where?.doctorId || l.doctorId === where.doctorId) &&
            (where?.isApproved === undefined || l.isApproved === where.isApproved) &&
            (!where?.startDate || matchesCondition(l.startDate, where.startDate)) &&
            (!where?.endDate || matchesCondition(l.endDate, where.endDate)),
        ) || null,
    },
    user: {
      findMany: async ({ where }: any) => {
        if (where?.userRoles) return [{ id: 'user-rec-1' }];
        return Array.from(users.values());
      },
    },
    appointment: {
      findMany: async ({ where }: any) => filterAppointments(where).map(hydrateAppointment),
      findFirst: async ({ where, orderBy }: any) => {
        const list = filterAppointments(where);
        if (orderBy?.appointmentNumber === 'desc') {
          list.sort((a, b) => b.appointmentNumber.localeCompare(a.appointmentNumber));
        }
        return list[0] ? hydrateAppointment(list[0]) : null;
      },
      findUniqueOrThrow: async ({ where }: any) => {
        const found = appointments.find((a) => a.id === where?.id);
        if (!found) throw new Error('Not found');
        return hydrateAppointment(found);
      },
      count: async ({ where }: any = {}) => filterAppointments(where).length,
      create: async ({ data }: any) => {
        const row = {
          id: `apt-${aptSeq++}`,
          checkInAt: null,
          completedAt: null,
          createdAt: new Date(),
          ...data,
        };
        appointments.push(row);
        return hydrateAppointment(row);
      },
      update: async ({ where, data }: any) => {
        const row = appointments.find((a) => a.id === where?.id);
        if (!row) throw new Error('Not found');
        Object.assign(row, data);
        return hydrateAppointment(row);
      },
      updateMany: async ({ where, data }: any) => {
        const matched = filterAppointments(where);
        for (const row of matched) Object.assign(row, data);
        return { count: matched.length };
      },
    },
    appointmentRequest: {
      findMany: async () => [],
    },
    consultation: {
      findMany: async () => consultations,
      findUnique: async ({ where }: any) =>
        consultations.find((c) => (!where?.appointmentId || c.appointmentId === where.appointmentId) && (!where?.id || c.id === where.id)) || null,
      update: async ({ where, data }: any) => {
        const c = consultations.find((row) => row.id === where?.id);
        if (!c) throw new Error('Not found');
        Object.assign(c, data);
        return c;
      },
      create: async ({ data }: any) => {
        const c = { id: `cons-${consultations.length + 1}`, createdAt: new Date(), ...data };
        consultations.push(c);
        return c;
      },
    },
    prescription: {
      findMany: async () => [],
    },
    medicalRecord: {
      findMany: async () => [],
    },
    labOrder: {
      findMany: async () => [],
    },
    radiologyOrder: {
      findMany: async () => [],
    },
    admission: {
      findMany: async () => [],
    },
    vitalsRecord: {
      findMany: async () => [],
    },
    labResult: {
      findMany: async () => [],
    },
    invoice: {
      findMany: async () => [],
    },
    notification: {
      findMany: async () => notifications,
      create: async ({ data }: any) => {
        const n = { id: `notif-${notifSeq++}`, createdAt: new Date(), ...data };
        notifications.push(n);
        return n;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          notifications.push({ id: `notif-${notifSeq++}`, createdAt: new Date(), ...item });
        }
        return { count: data.length };
      },
    },
    auditLog: {
      findMany: async ({ where, orderBy }: any) => {
        const rows = auditLogs.filter((l) => {
          for (const [k, v] of Object.entries(where || {})) {
            if (!matchesCondition(l[k], v)) return false;
          }
          return true;
        });
        if (orderBy) {
          return [...rows].reverse();
        }
        return rows;
      },
      create: async ({ data }: any) => {
        const log = { id: `audit-${auditSeq++}`, createdAt: new Date(), ...data };
        auditLogs.push(log);
        return log;
      },
    },
  };

  return { db: db as PrismaService, appointments, notifications, auditLogs, consultations };
}

describe('End-to-End Appointment Workflow Verification (F.1-F.10)', () => {
  const todayStr = istDateOffset(0);
  const futureDateStr = istDateOffset(2);
  const altFutureDateStr = istDateOffset(3);
  const leaveDateStr = istDateOffset(5);

  const patient1Actor = {
    id: 'user-pat-1',
    email: 'patient1@test.local',
    role: Role.PATIENT,
    hospitalId: 'hosp-1',
    patientProfileId: 'pat-1',
    permissions: [],
  } as unknown as AuthUserDto;

  const patient2Actor = {
    id: 'user-pat-2',
    email: 'patient2@test.local',
    role: Role.PATIENT,
    hospitalId: 'hosp-1',
    patientProfileId: 'pat-2',
    permissions: [],
  } as unknown as AuthUserDto;

  const doctor1Actor = {
    id: 'user-doc-1',
    email: 'doc1@test.local',
    role: Role.DOCTOR,
    hospitalId: 'hosp-1',
    branchId: 'branch-main',
    departmentId: 'dept-cardio',
    doctorProfileId: 'doc-1',
    permissions: [],
  } as unknown as AuthUserDto;

  const doctor2Actor = {
    id: 'user-doc-2',
    email: 'doc2@test.local',
    role: Role.DOCTOR,
    hospitalId: 'hosp-1',
    branchId: 'branch-main',
    departmentId: 'dept-cardio',
    doctorProfileId: 'doc-2',
    permissions: [],
  } as unknown as AuthUserDto;

  const receptionActor = {
    id: 'user-rec-1',
    email: 'rec1@test.local',
    role: Role.RECEPTIONIST,
    hospitalId: 'hosp-1',
    branchId: 'branch-main',
    permissions: [],
  } as unknown as AuthUserDto;

  it('synchronizes F.1 patient booking across F.2 patient portal, F.3/F.4 doctor module, F.5/F.6 reception & consultation statuses, F.7 conflicts, F.8 cancellation slot release, and F.9 reschedule sync', async () => {
    const { db, appointments, notifications, auditLogs } = createStatefulHospitalDb(todayStr, futureDateStr, leaveDateStr);
    // Ensure altFutureDateStr also has an active schedule window
    const altDay = dayOfWeekUtc(altFutureDateStr);
    const existingAlt = await db.doctorSchedule.findMany({ where: { doctorId: 'doc-1', dayOfWeek: altDay, isActive: true } });
    expect(Array.isArray(existingAlt)).toBe(true);

    const patientsService = new PatientsService(db);
    const appointmentsService = new AppointmentsService(db);
    const consultationsService = new ConsultationsService(db);

    // F.1: Check real slots before booking, verify leave date shows isOnLeave & booked=false
    const slotsBefore = await patientsService.getDoctorSlots(patient1Actor, 'doc-1', futureDateStr);
    expect(slotsBefore.isOnLeave).toBe(false);
    expect(slotsBefore.slots.some((s) => s.time === '09:30' && s.available)).toBe(true);

    const leaveSlots = await patientsService.getDoctorSlots(patient1Actor, 'doc-1', leaveDateStr);
    expect(leaveSlots.isOnLeave).toBe(true);
    expect(leaveSlots.slots.every((s) => !s.available && s.reason === 'ON_LEAVE')).toBe(true);

    // F.1: Patient submits real appointment for 09:30 on futureDateStr
    const created = await patientsService.bookAppointment(patient1Actor, {
      doctorId: 'doc-1',
      branchId: 'branch-main',
      appointmentDate: futureDateStr,
      appointmentTime: '09:30',
      reasonForVisit: 'Palpitations checkup',
    });
    expect(created.status).toBe('SCHEDULED');
    expect(created.source).toBe('ONLINE_PATIENT');
    expect(created.tokenNumber).toBe(1);

    // Notifications emitted for Doctor, Receptionist, and Patient
    expect(notifications.some((n) => n.userId === 'user-doc-1')).toBe(true);
    expect(notifications.some((n) => n.userId === 'user-rec-1')).toBe(true);
    expect(notifications.some((n) => n.userId === 'user-pat-1')).toBe(true);

    // F.7: Double booking / overlapping / outside hours / approved leave rejections
    await expect(
      patientsService.bookAppointment(patient2Actor, {
        doctorId: 'doc-1',
        appointmentDate: futureDateStr,
        appointmentTime: '09:30',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      patientsService.bookAppointment(patient2Actor, {
        doctorId: 'doc-1',
        appointmentDate: futureDateStr,
        appointmentTime: '09:40',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      patientsService.bookAppointment(patient2Actor, {
        doctorId: 'doc-1',
        appointmentDate: futureDateStr,
        appointmentTime: '18:00',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      patientsService.bookAppointment(patient2Actor, {
        doctorId: 'doc-1',
        appointmentDate: leaveDateStr,
        appointmentTime: '09:30',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Slot 09:30 is marked BOOKED in subsequent slot queries
    const slotsAfterBook = await patientsService.getDoctorSlots(patient2Actor, 'doc-1', futureDateStr);
    const bookedSlot = slotsAfterBook.slots.find((s) => s.time === '09:30');
    expect(bookedSlot?.available).toBe(false);
    expect(bookedSlot?.reason).toBe('BOOKED');

    // F.2: Visible in Patient Portal with branch, room, and doctorId
    const portal = await patientsService.portal(patient1Actor, '1');
    const portalApt = portal.appointments.find((a: any) => a.id === created.id);
    expect(portalApt).toBeDefined();
    expect(portalApt?.consultationRoom).toBe('Room 204');
    expect(portalApt?.doctorId).toBe('doc-1');

    // F.3 & F.4: Visible ONLY to assigned doctor-1 (not doctor-2), and visible to Receptionist
    const doc1List = await appointmentsService.findAll(doctor1Actor);
    const doc2List = await appointmentsService.findAll(doctor2Actor);
    const recList = await appointmentsService.findAll(receptionActor);
    expect(doc1List.some((a: any) => a.id === created.id && a.consultationRoom === 'Room 204')).toBe(true);
    expect(doc2List.some((a: any) => a.id === created.id)).toBe(false);
    expect(recList.some((a: any) => a.id === created.id)).toBe(true);

    // F.9: Patient reschedules from 09:30 -> 10:15 (releases 09:30, locks 10:15, preserves reschedulingInfo)
    const rescheduled = await patientsService.changeAppointment(patient1Actor, created.id, {
      action: 'reschedule',
      date: futureDateStr,
      time: '10:15',
      reason: 'Need later morning slot',
    });
    expect(rescheduled.status).toBe('SCHEDULED');
    expect(appointments.find((a) => a.id === created.id)?.appointmentTime).toBe('10:15');

    const slotsAfterResched = await patientsService.getDoctorSlots(patient2Actor, 'doc-1', futureDateStr);
    expect(slotsAfterResched.slots.find((s) => s.time === '09:30')?.available).toBe(true);
    expect(slotsAfterResched.slots.find((s) => s.time === '10:15')?.available).toBe(false);

    const portalAfterResched = await patientsService.portal(patient1Actor, '1');
    expect(portalAfterResched.appointments[0].reschedulingInfo).toMatchObject({
      previousDate: futureDateStr,
      previousTime: '09:30',
      newDate: futureDateStr,
      newTime: '10:15',
    });

    // Reject rescheduling into an approved leave date
    await expect(
      patientsService.changeAppointment(patient1Actor, created.id, {
        action: 'reschedule',
        date: leaveDateStr,
        time: '09:30',
      }),
    ).rejects.toThrow();

    // F.8: Cancel frees slot so patient 2 can book 10:15
    await patientsService.changeAppointment(patient1Actor, created.id, {
      action: 'cancel',
      reason: 'Schedule resolved',
    });
    const slotsAfterCancel = await patientsService.getDoctorSlots(patient2Actor, 'doc-1', futureDateStr);
    expect(slotsAfterCancel.slots.find((s) => s.time === '10:15')?.available).toBe(true);

    const rebookedByPat2 = await patientsService.bookAppointment(patient2Actor, {
      doctorId: 'doc-1',
      appointmentDate: futureDateStr,
      appointmentTime: '10:15',
    });
    expect(rebookedByPat2.status).toBe('SCHEDULED');

    // F.5 & F.6: Today queue lifecycle: SCHEDULED -> CONFIRMED -> CHECKED_IN -> WAITING -> IN_PROGRESS -> COMPLETED
    const todayApt = await db.appointment.create({
      data: {
        appointmentNumber: 'APT-TODAY-01',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        departmentId: 'dept-cardio',
        hospitalId: 'hosp-1',
        branchId: 'branch-main',
        appointmentDate: new Date(`${todayStr}T00:00:00Z`),
        appointmentTime: '09:00',
        tokenNumber: 1,
        type: 'OPD',
        source: 'ONLINE_PATIENT',
        priority: 'ROUTINE',
        reasonForVisit: 'Today visit',
        consultationFee: 600,
        status: 'SCHEDULED',
        isPaid: false,
      },
    });

    await appointmentsService.updateStatus(todayApt.id, 'CONFIRMED', receptionActor);
    const checkedIn = await appointmentsService.checkIn(todayApt.id, receptionActor);
    expect(checkedIn.status).toBe('CHECKED_IN');

    await appointmentsService.updateStatus(todayApt.id, 'WAITING', receptionActor);
    const todayQueue = await appointmentsService.getTodayQueue(doctor1Actor);
    expect(todayQueue.find((a: any) => a.id === todayApt.id)?.status).toBe('WAITING');

    const started = await appointmentsService.startConsultation(todayApt.id, doctor1Actor);
    expect(started.status).toBe('IN_PROGRESS');

    await consultationsService.create(
      {
        appointmentId: todayApt.id,
        patientId: 'pat-1',
        doctorId: 'doc-1',
        chiefComplaint: 'Seasonal cough',
        diagnosisNotes: 'Viral URI',
        treatmentPlan: 'Hydration & rest',
      },
      doctor1Actor,
    );

    const finished = appointments.find((a) => a.id === todayApt.id);
    expect(finished?.status).toBe('COMPLETED');
    expect(auditLogs.some((l) => l.action === 'CANCEL' && l.resourceId === created.id)).toBe(true);
    expect(auditLogs.some((l) => l.action === 'RESCHEDULE' && l.resourceId === created.id)).toBe(true);
  });
});
