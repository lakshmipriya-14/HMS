import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  AuthUserDto,
  CompletePostOpNoteDto,
  CreateSurgeryCaseDto,
  Role,
  UpdateWhoChecklistDto,
} from '@multispeciality-hms/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { resolveOperationalScope } from '../common/utils/operational-scope';

const SURGERY_INCLUDE = {
  patient: {
    select: { id: true, uhid: true, firstName: true, lastName: true, gender: true, dateOfBirth: true },
  },
  surgeon: {
    include: {
      employee: { include: { user: { select: { firstName: true, lastName: true } } } },
    },
  },
} as const;

@Injectable()
export class SurgeryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthUserDto, status?: string, requestedBranchId?: string) {
    const scope = resolveOperationalScope(actor, requestedBranchId);
    return this.prisma.surgeryCase.findMany({
      where: {
        hospitalId: scope.hospitalId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }, { createdAt: 'desc' }],
      include: SURGERY_INCLUDE,
    });
  }

  async create(dto: CreateSurgeryCaseDto, actor: AuthUserDto) {
    if (!dto?.patientId?.trim() || !dto.procedureName?.trim() || !dto.otRoom?.trim()) {
      throw new BadRequestException('Patient, procedure name, and OT room are required.');
    }
    if (!dto.scheduledDate?.trim() || !dto.scheduledTime?.trim() || !dto.anaesthesiaType?.trim()) {
      throw new BadRequestException('Scheduled date, time slot, and anaesthesia type are required.');
    }

    const scheduledDate = new Date(dto.scheduledDate);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new BadRequestException('Scheduled date must be a valid date (YYYY-MM-DD).');
    }

    const scope = resolveOperationalScope(actor);

    const requestedSurgeonId =
      actor.role === Role.DOCTOR && actor.doctorProfileId
        ? actor.doctorProfileId
        : dto.surgeonId?.trim() || actor.doctorProfileId;

    if (!requestedSurgeonId) {
      throw new BadRequestException('Surgeon profile ID is required to schedule surgery.');
    }

    const doctor = await this.prisma.doctor.findFirst({
      where: {
        id: requestedSurgeonId,
        hospitalId: scope.hospitalId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
    });
    if (!doctor) {
      throw new NotFoundException('Surgeon profile not found in this hospital branch.');
    }

    const patientIdentifier = dto.patientId.trim();
    const patient = await this.prisma.patient.findFirst({
      where: {
        hospitalId: scope.hospitalId,
        OR: [{ id: patientIdentifier }, { uhid: patientIdentifier }],
      },
    });
    if (!patient) {
      throw new NotFoundException('Patient record not found in this hospital.');
    }

    const year = new Date().getFullYear();
    const count = await this.prisma.surgeryCase.count({
      where: { hospitalId: scope.hospitalId },
    });
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    const caseNumber = `OT-${year}-${String(count + 1).padStart(4, '0')}-${suffix}`;

    return this.prisma.surgeryCase.create({
      data: {
        caseNumber,
        patientId: patient.id,
        surgeonId: doctor.id,
        hospitalId: doctor.hospitalId,
        branchId: doctor.branchId,
        procedureName: dto.procedureName.trim(),
        otRoom: dto.otRoom.trim(),
        scheduledDate,
        scheduledTime: dto.scheduledTime.trim(),
        estimatedDurationMin: dto.estimatedDurationMin ?? 90,
        anaesthesiaType: dto.anaesthesiaType.trim(),
        anaesthetistName: dto.anaesthetistName?.trim() || null,
        priority: dto.priority || 'ELECTIVE',
        status: 'SCHEDULED',
      },
      include: SURGERY_INCLUDE,
    });
  }

  async updateWhoChecklist(id: string, dto: UpdateWhoChecklistDto, actor: AuthUserDto) {
    if (!dto || !['SIGN_IN', 'TIME_OUT', 'SIGN_OUT'].includes(dto.stage)) {
      throw new BadRequestException('WHO checklist stage must be SIGN_IN, TIME_OUT, or SIGN_OUT.');
    }
    if (!dto.checklist || typeof dto.checklist !== 'object') {
      throw new BadRequestException('Checklist payload is required.');
    }

    const existing = await this.findScopedCase(id, actor);
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new BadRequestException('Cannot update WHO checklist on a completed or cancelled surgery.');
    }

    const checklistJson = dto.checklist as Prisma.InputJsonValue;
    const data: Prisma.SurgeryCaseUpdateInput =
      dto.stage === 'SIGN_IN'
        ? { signInChecklist: checklistJson, status: 'SIGN_IN_DONE' }
        : dto.stage === 'TIME_OUT'
        ? { timeOutChecklist: checklistJson, status: 'TIME_OUT_DONE' }
        : { signOutChecklist: checklistJson, status: 'POST_OP_DONE' };

    return this.prisma.surgeryCase.update({
      where: { id: existing.id },
      data,
      include: SURGERY_INCLUDE,
    });
  }

  async recordPostOp(id: string, dto: CompletePostOpNoteDto, actor: AuthUserDto) {
    if (!dto?.operativeFindings?.trim() || !dto?.pacuInstructions?.trim()) {
      throw new BadRequestException('Operative findings and PACU instructions are required.');
    }

    const existing = await this.findScopedCase(id, actor);
    if (existing.status === 'CANCELLED') {
      throw new BadRequestException('Cannot record post-operative notes on a cancelled surgery.');
    }

    return this.prisma.surgeryCase.update({
      where: { id: existing.id },
      data: {
        operativeFindings: dto.operativeFindings.trim(),
        implantsUsed: dto.implantsUsed?.trim() || null,
        estimatedBloodLossMl:
          typeof dto.estimatedBloodLossMl === 'number' && Number.isFinite(dto.estimatedBloodLossMl)
            ? Math.max(0, Math.round(dto.estimatedBloodLossMl))
            : null,
        pacuInstructions: dto.pacuInstructions.trim(),
        status: 'COMPLETED',
        completedAt: new Date(),
      },
      include: SURGERY_INCLUDE,
    });
  }

  private async findScopedCase(id: string, actor: AuthUserDto) {
    const scope = resolveOperationalScope(actor);
    const existing = await this.prisma.surgeryCase.findFirst({
      where: {
        id,
        hospitalId: scope.hospitalId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
    });
    if (!existing) {
      throw new NotFoundException('Surgery case not found in your hospital branch.');
    }
    return existing;
  }
}
