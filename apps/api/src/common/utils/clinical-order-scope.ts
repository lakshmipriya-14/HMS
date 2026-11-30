import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveOperationalScope } from './operational-scope';

export async function resolveClinicalOrderScope(prisma: PrismaService, actor: AuthUserDto, doctorId?: string, patientId?: string) {
  const scope = resolveOperationalScope(actor);
  const effectiveDoctorId = doctorId || actor.doctorProfileId;
  if (!effectiveDoctorId) {
    throw new ForbiddenException('Doctor profile is required for clinical orders.');
  }
  if (actor.role === Role.DOCTOR && actor.doctorProfileId && actor.doctorProfileId !== effectiveDoctorId) {
    throw new ForbiddenException('An order must use your assigned doctor profile.');
  }
  const doctor = await prisma.doctor.findFirst({
    where: { id: effectiveDoctorId, ...scope, employee: { user: { deletedAt: null, isActive: true } } },
    select: { id: true, hospitalId: true, branchId: true },
  });
  if (!doctor) throw new NotFoundException('Doctor not found.');
  if (patientId) {
    const patient = await prisma.patient.findFirst({
      where: {
        id: patientId,
        hospitalId: doctor.hospitalId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!patient) throw new NotFoundException('Patient not found in this hospital.');
  }
  return doctor;
}

export async function auditClinicalOrder(tx: Prisma.TransactionClient, actor: AuthUserDto,
  scope: { hospitalId: string; branchId: string }, resource: 'PRESCRIPTION' | 'LAB_ORDER' | 'RADIOLOGY_ORDER', id: string) {
  await tx.auditLog.create({ data: {
    hospitalId: scope.hospitalId,
    branchId: scope.branchId,
    userId: actor.id, userEmail: actor.email, userRole: actor.role,
    action: 'CREATE', resource, resourceId: id,
  } });
}
