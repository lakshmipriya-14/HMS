import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { ConsultationsService } from '../consultations/consultations.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { resolveClinicalOrderScope } from '../common/utils/clinical-order-scope';
import { PrismaService } from '../prisma/prisma.service';
import { DoctorsService } from './doctors.service';

const actor = {
  id: 'user', email: 'doctor@example.test', role: Role.DOCTOR, hospitalId: 'hospital',
  branchId: 'branch', departmentId: 'department', doctorProfileId: 'doctor', permissions: [],
} as unknown as AuthUserDto;

const dto = {
  appointmentId: 'appointment', doctorId: 'doctor', patientId: 'patient',
  chiefComplaint: 'Reported symptom', diagnosisNotes: 'Documented assessment', treatmentPlan: 'Follow-up plan',
};

describe('Doctor workspace boundaries', () => {
  it('denies self-workspace reads to a different active role before querying', async () => {
    const findFirst = jest.fn();
    const prisma = { doctor: { findFirst } } as unknown as PrismaService;
    await expect(new DoctorsService(prisma).workspace({ ...actor, role: Role.PATIENT }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('denies orders that claim another doctor before querying', async () => {
    await expect(resolveClinicalOrderScope({} as PrismaService, actor, 'other-doctor', 'patient'))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a round note for an admission outside the doctor assignment', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const create = jest.fn();
    const tx = { admission: { findFirst }, auditLog: { create } };
    const prisma = { $transaction: (callback: (db: typeof tx) => unknown) => callback(tx) } as unknown as PrismaService;
    await expect(new DoctorsService(prisma).recordProgressNote({
      admissionId: 'other-admission', progressNote: 'Documented observations',
    }, actor)).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      hospitalId: actor.hospitalId, branchId: actor.branchId, admittingDoctorId: actor.doctorProfileId, status: 'ADMITTED',
    }) }));
    expect(create).not.toHaveBeenCalled();
  });

  it('links an accepted round note to the doctor, branch, and admission in the audit log', async () => {
    const create = jest.fn().mockResolvedValue({ createdAt: new Date('2026-11-26T00:00:00Z') });
    const tx = {
      admission: { findFirst: jest.fn().mockResolvedValue({ id: 'admission', branchId: actor.branchId,
        patient: { firstName: 'Demo', lastName: 'Patient' } }) },
      auditLog: { create },
    };
    const prisma = { $transaction: (callback: (db: typeof tx) => unknown) => callback(tx) } as unknown as PrismaService;
    await expect(new DoctorsService(prisma).recordProgressNote({
      admissionId: 'admission', progressNote: ' Documented observations ',
    }, actor)).resolves.toMatchObject({ admissionId: 'admission', progressNote: 'Documented observations' });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      hospitalId: actor.hospitalId, branchId: actor.branchId, userId: actor.id,
      action: 'DOCTOR_ROUND', resource: 'ADMISSION', resourceId: 'admission',
    }) }));
  });

  it('denies finalization if the appointment does not exist in the doctor scope', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const tx = { appointment: { findFirst } };
    const prisma = { $transaction: (callback: (db: typeof tx) => unknown) => callback(tx) } as unknown as PrismaService;
    await expect(new ConsultationsService(prisma).create(dto, actor)).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({ where: {
      id: dto.appointmentId, doctorId: actor.doctorProfileId, hospitalId: actor.hospitalId,
      branchId: actor.branchId, departmentId: actor.departmentId,
    } });
  });

  it('does not create a second consultation if the appointment cannot transition', async () => {
    const create = jest.fn();
    const tx = {
      appointment: {
        findFirst: jest.fn().mockResolvedValue({ id: dto.appointmentId, patientId: dto.patientId, doctorId: dto.doctorId }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      consultation: { create },
    };
    const prisma = { $transaction: (callback: (db: typeof tx) => unknown) => callback(tx) } as unknown as PrismaService;
    await expect(new ConsultationsService(prisma).create(dto, actor)).rejects.toBeInstanceOf(ConflictException);
    expect(create).not.toHaveBeenCalled();
  });

  it('persists doctor experienceYears and consultationRoom via self profile update', async () => {
    const userUpdate = jest.fn().mockResolvedValue({ id: actor.id });
    const doctorUpdate = jest.fn().mockResolvedValue({ id: actor.doctorProfileId, experienceYears: 12 });
    const auditCreate = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const tx = {
      user: { update: userUpdate },
      doctor: { update: doctorUpdate },
      auditLog: { create: auditCreate },
    };
    const prisma = {
      doctor: { findFirst: jest.fn().mockResolvedValue({ id: actor.doctorProfileId, hospitalId: actor.hospitalId, branchId: actor.branchId }) },
      $transaction: (callback: (db: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaService;

    await expect(
      new DoctorsService(prisma).updateContact(actor, { experienceYears: 12, consultationRoom: 'Room 204' }),
    ).resolves.toEqual({ success: true });
    expect(doctorUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ experienceYears: 12 }),
    }));
    expect(auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: 'UPDATE_CLINICAL_SETTINGS',
        resource: 'DOCTOR',
        details: { consultationRoom: 'Room 204' },
      }),
    }));
  });

  it('returns approved, pending, and rejected leave history with remarks and duration', async () => {
    const prisma = {
      doctor: {
        findFirst: jest.fn().mockResolvedValue({
          id: actor.doctorProfileId,
          hospitalId: actor.hospitalId,
          employee: { user: { firstName: 'Demo', lastName: 'Doctor' } },
          leaves: [
            {
              id: 'leave-app',
              startDate: new Date('2026-12-01T00:00:00Z'),
              endDate: new Date('2026-12-03T00:00:00Z'),
              reason: 'Medical Conference',
              isApproved: true,
              createdAt: new Date('2026-11-25T00:00:00Z'),
            },
          ],
        }),
      },
      auditLog: {
        findMany: jest.fn().mockResolvedValue([
          {
            resourceId: 'leave-app',
            action: 'APPROVE',
            details: { doctorId: actor.doctorProfileId, notes: 'Approved by Admin' },
            userEmail: 'admin@demo.test',
            createdAt: new Date('2026-11-26T00:00:00Z'),
          },
          {
            resourceId: 'leave-rej',
            action: 'REJECT',
            details: {
              doctorId: actor.doctorProfileId,
              startDate: '2026-12-10T00:00:00.000Z',
              endDate: '2026-12-11T00:00:00.000Z',
              leaveReason: 'Personal leave',
              notes: 'OPD coverage needed',
            },
            userEmail: 'admin@demo.test',
            createdAt: new Date('2026-11-27T00:00:00Z'),
          },
        ]),
      },
    } as unknown as PrismaService;

    const history = await new DoctorsService(prisma).getMyLeaves(actor);
    expect(history).toHaveLength(2);
    const rejected = history.find((l) => l.id === 'leave-rej');
    const approved = history.find((l) => l.id === 'leave-app');
    expect(rejected).toMatchObject({ status: 'REJECTED', durationDays: 2, remarks: 'OPD coverage needed', reason: 'Personal leave' });
    expect(approved).toMatchObject({ status: 'APPROVED', durationDays: 3, remarks: 'Approved by Admin' });
  });

  it('enriches doctor appointments with room, cancellation, and rescheduling info', async () => {
    const prisma = {
      appointment: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'apt-1',
            doctorId: actor.doctorProfileId,
            hospitalId: actor.hospitalId,
            status: 'CANCELLED',
            reasonForVisit: 'Checkup [Cancelled: Patient unavailable]',
            doctor: { employee: { user: { firstName: 'Demo', lastName: 'Doctor' } } },
          },
        ]),
      },
      auditLog: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ resourceId: actor.doctorProfileId, details: { consultationRoom: 'Cabin 12' } }])
          .mockResolvedValueOnce([
            {
              resourceId: 'apt-1',
              action: 'CANCEL',
              details: { reason: 'Patient unavailable', cancelledByRole: 'PATIENT' },
              userEmail: 'patient@demo.test',
              userRole: 'PATIENT',
              createdAt: new Date('2026-11-29T10:00:00Z'),
            },
            {
              resourceId: 'apt-1',
              action: 'RESCHEDULE',
              details: { previousDate: '2026-11-28', previousTime: '09:30', newDate: '2026-11-30', newTime: '10:30' },
              userEmail: 'reception@demo.test',
              userRole: 'RECEPTIONIST',
              createdAt: new Date('2026-11-28T09:00:00Z'),
            },
          ]),
      },
    } as unknown as PrismaService;

    const list = await new AppointmentsService(prisma).findAll(actor, { doctorId: actor.doctorProfileId });
    expect(list[0]).toMatchObject({
      consultationRoom: 'Cabin 12',
      cleanReasonForVisit: 'Checkup',
      cancellationInfo: expect.objectContaining({ reason: 'Patient unavailable', cancelledByRole: 'PATIENT' }),
      reschedulingInfo: expect.objectContaining({ previousDate: '2026-11-28', previousTime: '09:30' }),
    });
  });
});
