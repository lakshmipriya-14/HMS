import { auditClinicalOrder, resolveClinicalOrderScope } from '../common/utils/clinical-order-scope';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { resolveOperationalScope } from '../common/utils/operational-scope';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUserDto, CreateRadiologyOrderDto, UploadRadiologyReportDto, Role } from '@multispeciality-hms/contracts';

@Injectable()
export class RadiologyService {
  constructor(private prisma: PrismaService) {}

  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.radiologyOrder.count();
    const sequence = (count + 1).toString().padStart(4, '0');
    return `RAD-${year}-${sequence}`;
  }

  async getCatalogue() {
    return this.prisma.radiologyTest.findMany({
      where: { isActive: true },
      orderBy: { modality: 'asc' },
    });
  }

  async createOrder(dto: CreateRadiologyOrderDto, actor: AuthUserDto) {
    const effectiveDoctorId = dto.doctorId || actor.doctorProfileId;
    const doctor = await resolveClinicalOrderScope(this.prisma, actor, effectiveDoctorId, dto.patientId);
    const rawPriority = String(dto.priority || 'ROUTINE').toUpperCase();
    const normalizedPriority = rawPriority === 'STAT' ? 'STAT_EMERGENCY' : rawPriority;

    const orderNumber = await this.generateOrderNumber();

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.radiologyOrder.create({
        data: {
          orderNumber,
          patientId: dto.patientId,
          doctorId: doctor.id,
          testId: dto.testId,
          priority: normalizedPriority,
          clinicalIndication: dto.clinicalIndication,
          status: 'ORDERED',
          hospitalId: doctor.hospitalId,
          branchId: doctor.branchId,
        },
        include: {
          patient: { select: { id: true, uhid: true, firstName: true, lastName: true } },
          test: true,
        },
      });
      await auditClinicalOrder(tx, actor, doctor, 'RADIOLOGY_ORDER', order.id);
      return order;
    });
  }

  async getWorklist(actor: AuthUserDto, patientId?: string) {
    const { hospitalId, branchId, departmentId } = resolveOperationalScope(actor);
    const isDoctor = actor.role === Role.DOCTOR;
    if (isDoctor && !actor.doctorProfileId) throw new ForbiddenException('Missing doctor assignment.');
    const rows = await this.prisma.radiologyOrder.findMany({
      where: {
        hospitalId,
        branchId,
        ...(patientId ? { patientId } : {}),
        ...(isDoctor
          ? patientId
            ? { OR: [{ doctorId: actor.doctorProfileId }, { reportReleasedAt: { not: null } }] }
            : { doctorId: actor.doctorProfileId }
          : {}),
        doctor: departmentId && !patientId ? { departmentId } : undefined,
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      include: {
        patient: { select: { id: true, uhid: true, firstName: true, lastName: true, gender: true, dateOfBirth: true } },
        doctor: {
          include: {
            employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
        test: true,
        releasedBy: { select: { firstName: true, lastName: true } },
      },
    });
    if (!isDoctor) return rows;
    return rows.map((row) => row.reportReleasedAt && actor.permissions.includes('RADIOLOGY_REPORTS:VIEW')
      ? row : { ...row, findings: null, impression: null, imageUrl: null, criticalAlert: false });
  }

  async uploadReport(orderId: string, dto: UploadRadiologyReportDto, actor: AuthUserDto) {
    const { hospitalId, branchId } = resolveOperationalScope(actor);
    return this.prisma.radiologyOrder.update({
      where: { id: orderId, hospitalId, branchId },
      data: {
        status: 'REPORT_RELEASED',
        findings: dto.findings,
        impression: dto.impression,
        criticalAlert: dto.criticalAlert,
        imageUrl: dto.imageUrl,
        reportReleasedAt: new Date(),
        releasedByUserId: actor.id,
      },
      include: { test: true, patient: true },
    });
  }
}
