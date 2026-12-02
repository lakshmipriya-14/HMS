import { auditClinicalOrder, resolveClinicalOrderScope } from '../common/utils/clinical-order-scope';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateLabOrderDto, EnterLabResultsDto, AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { resolveOperationalScope, assertBranchAccess } from '../common/utils/operational-scope';

const ALLOWED_LAB_STATUSES = new Set([
  'ORDERED',
  'PAYMENT_PENDING',
  'SCHEDULED',
  'SAMPLE_COLLECTION_PENDING',
  'COLLECTED',
  'PROCESSING',
  'RESULTS_ENTERED',
  'AWAITING_VERIFICATION',
  'VERIFICATION_REJECTED',
  'VERIFIED',
  'PUBLISHED',
  'COMPLETED',
  'CANCELLED',
  'PARTIALLY_COMPLETED',
  'REPORT_AMENDED',
  'REJECTED',
]);

@Injectable()
export class LaboratoryService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly realtime?: RealtimeGateway,
  ) {}

  private assertLabStaff(actor?: AuthUserDto) {
    if (!actor) return;
    const allowedRoles = new Set<Role>([Role.LAB_TECHNICIAN, Role.HOSPITAL_ADMIN, Role.SUPER_ADMIN]);
    if (!allowedRoles.has(actor.role)) {
      throw new ForbiddenException('Only authorized laboratory professionals can process, verify, or publish lab reports.');
    }
  }

  private async generateOrderNumber(client: any = this.prisma): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `LAB-${year}-`;
    let maxSeq = 0;
    if (typeof client.labOrder.findMany === 'function') {
      const existing = await client.labOrder.findMany({
        where: { orderNumber: { startsWith: prefix } },
        select: { orderNumber: true },
      });
      for (const row of existing) {
        const parsed = parseInt(String(row.orderNumber || '').slice(prefix.length), 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) maxSeq = parsed;
      }
    }
    const count = await client.labOrder.count();
    const sequence = (Math.max(maxSeq, count) + 1).toString().padStart(4, '0');
    return `${prefix}${sequence}`;
  }

  private async notifyBranchLabStaff(
    hospitalId: string,
    branchId: string,
    title: string,
    message: string,
    type = 'LAB_RESULT',
  ) {
    try {
      if (!this.prisma.user?.findMany || !this.prisma.notification?.createMany) return;
      const labUsers = await this.prisma.user.findMany({
        where: {
          hospitalId,
          isActive: true,
          deletedAt: null,
          userRoles: {
            some: {
              hospitalId,
              branchId,
              role: { name: Role.LAB_TECHNICIAN },
            },
          },
        },
        select: { id: true },
      });
      if (labUsers.length === 0) return;
      await this.prisma.notification.createMany({
        data: labUsers.map((u) => ({
          hospitalId,
          branchId,
          userId: u.id,
          type,
          title,
          message,
        })),
      });
    } catch {
      // Non-blocking notification failure must never rollback clinical orders
    }
  }

  async getCatalogue() {
    return this.prisma.labTest.findMany({
      where: { isActive: true },
      include: { parameters: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async createOrder(dto: CreateLabOrderDto, actor: AuthUserDto) {
    if (!dto?.patientId || !Array.isArray(dto.testIds) || dto.testIds.length === 0) {
      throw new BadRequestException('Select a patient and at least one laboratory test.');
    }
    const testIds = Array.from(new Set(dto.testIds.filter((id) => typeof id === 'string' && id.trim())));
    if (testIds.length === 0) {
      throw new BadRequestException('Select at least one valid laboratory test.');
    }

    const effectiveDoctorId = dto.doctorId || actor.doctorProfileId;
    const doctor = await resolveClinicalOrderScope(this.prisma, actor, effectiveDoctorId, dto.patientId);

    const activeTests = await this.prisma.labTest.findMany({
      where: { id: { in: testIds }, isActive: true },
      select: { id: true, name: true },
    });
    if (activeTests.length !== testIds.length) {
      throw new NotFoundException('One or more selected laboratory tests were not found or are inactive.');
    }

    const rawPriority = String(dto.priority || 'ROUTINE').toUpperCase();
    const normalizedPriority = rawPriority === 'STAT' ? 'STAT_EMERGENCY' : rawPriority;

    const order = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.generateOrderNumber(tx);
      const barcode = `BAR-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const created = await tx.labOrder.create({
        data: {
          orderNumber,
          barcode,
          patientId: dto.patientId,
          doctorId: doctor.id,
          hospitalId: doctor.hospitalId,
          branchId: doctor.branchId,
          priority: normalizedPriority,
          clinicalNotes: dto.clinicalNotes?.trim() || null,
          status: 'ORDERED',
          orderItems: {
            create: testIds.map((testId) => ({ labTestId: testId })),
          },
        },
        include: {
          patient: { select: { id: true, uhid: true, firstName: true, lastName: true } },
          doctor: { include: { employee: { include: { user: { select: { firstName: true, lastName: true } } } } } },
          orderItems: { include: { labTest: { include: { parameters: true } } } },
        },
      });
      await auditClinicalOrder(tx, actor, doctor, 'LAB_ORDER', created.id);
      return created;
    });

    const testNames = activeTests.map((t) => t.name).join(', ');
    const priorityTitle =
      normalizedPriority === 'STAT_EMERGENCY'
        ? 'STAT Laboratory Order (Sample Collection Assigned)'
        : normalizedPriority === 'URGENT'
        ? 'Urgent Laboratory Order (Sample Collection Assigned)'
        : 'New Laboratory Order (Sample Collection Assigned)';
    await this.notifyBranchLabStaff(
      doctor.hospitalId,
      doctor.branchId,
      priorityTitle,
      `${order.patient.firstName} ${order.patient.lastName} (${order.patient.uhid}) · ${testNames} (${order.orderNumber}).`,
      normalizedPriority === 'STAT_EMERGENCY' ? 'CRITICAL_ALERT' : 'LAB_RESULT',
    );

    return { ...order, workflowStatus: order.status };
  }

  async getWorklist(actor?: AuthUserDto, branchId?: string, filters?: { patientId?: string; status?: string }) {
    const isDoctor = actor?.role === Role.DOCTOR;
    if (isDoctor && !actor.doctorProfileId) throw new ForbiddenException('Missing doctor assignment.');
    const where: any = {};
    if (filters?.patientId) where.patientId = filters.patientId;
    if (filters?.status && ALLOWED_LAB_STATUSES.has(filters.status.toUpperCase())) {
      where.status = filters.status.toUpperCase();
    }

    if (actor) {
      const scope = resolveOperationalScope(actor, branchId);
      where.hospitalId = scope.hospitalId;
      if (isDoctor) {
        if (filters?.patientId) {
          where.OR = [
            { doctorId: actor.doctorProfileId },
            { reportReleasedAt: { not: null } },
          ];
        } else {
          where.doctorId = actor.doctorProfileId;
        }
      }
      if (scope.departmentId && !filters?.patientId) where.doctor = { departmentId: scope.departmentId };
      if (scope.branchId) where.branchId = scope.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    const rows = await this.prisma.labOrder.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      include: {
        patient: { select: { id: true, uhid: true, firstName: true, lastName: true, gender: true, dateOfBirth: true } },
        doctor: {
          include: {
            employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
        releasedBy: { select: { firstName: true, lastName: true } },
        orderItems: { include: { labTest: { include: { parameters: true } } } },
        results: { include: { parameter: true } },
      },
    });

    const auditByOrder = new Map<string, any[]>();
    if (rows.length > 0 && this.prisma.auditLog?.findMany) {
      const logs = await this.prisma.auditLog.findMany({
        where: {
          resource: 'LAB_ORDER',
          resourceId: { in: rows.map((r) => r.id) },
          action: { in: ['VERIFY', 'VERIFY_REJECT', 'PUBLISH', 'AMEND', 'CANCEL'] },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { resourceId: true, action: true, details: true, userEmail: true, createdAt: true },
      });
      for (const l of logs) {
        if (!l.resourceId) continue;
        const arr = auditByOrder.get(l.resourceId) ?? [];
        arr.push(l);
        auditByOrder.set(l.resourceId, arr);
      }
    }

    return rows.map((row: any) => {
      const orderAudits = auditByOrder.get(row.id) ?? [];
      const hasAmend = orderAudits.some((l) => l.action === 'AMEND');
      const rejectLog = orderAudits.find((l) => l.action === 'VERIFY_REJECT');
      const rejectDetails =
        rejectLog?.details && typeof rejectLog.details === 'object' && !Array.isArray(rejectLog.details)
          ? (rejectLog.details as Record<string, unknown>)
          : undefined;

      const workflowStatus =
        row.status === 'COMPLETED' && row.reportReleasedAt
          ? hasAmend
            ? 'REPORT_AMENDED'
            : 'PUBLISHED'
          : row.status;

      const safeResults =
        !isDoctor || (row.reportReleasedAt && actor?.permissions.includes('LAB_RESULTS:VIEW')) ? row.results : [];

      return {
        ...row,
        workflowStatus,
        verificationRemarks: typeof rejectDetails?.remarks === 'string' ? rejectDetails.remarks : null,
        results: safeResults,
      };
    });
  }

  async collectSample(orderId: string, barcode?: string, actor?: AuthUserDto) {
    this.assertLabStaff(actor);
    const order = await this.prisma.labOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) {
      assertBranchAccess(actor, order.branchId);
    }
    if (['CANCELLED', 'COMPLETED'].includes(order.status)) {
      throw new ConflictException(`Cannot collect sample for an order with status ${order.status}.`);
    }

    return this.prisma.labOrder.update({
      where: { id: orderId },
      data: {
        status: 'COLLECTED',
        sampleCollectedAt: new Date(),
        ...(barcode?.trim() ? { barcode: barcode.trim() } : {}),
      },
    });
  }

  async updateStatus(orderId: string, status: string, reason?: string, actor?: AuthUserDto) {
    const normalized = String(status || '').trim().toUpperCase();
    if (!ALLOWED_LAB_STATUSES.has(normalized)) {
      throw new BadRequestException('Invalid laboratory order status.');
    }
    const order = await this.prisma.labOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) assertBranchAccess(actor, order.branchId);

    if (actor?.role === Role.DOCTOR) {
      if (normalized !== 'CANCELLED' || order.doctorId !== actor.doctorProfileId) {
        throw new ForbiddenException('Doctors can only cancel their own uncollected laboratory orders.');
      }
      if (!['ORDERED', 'PAYMENT_PENDING', 'SCHEDULED', 'SAMPLE_COLLECTION_PENDING'].includes(order.status)) {
        throw new ConflictException('Samples have already been collected or processed; ask Lab staff to update.');
      }
    } else {
      this.assertLabStaff(actor);
    }

    const updated = await this.prisma.labOrder.update({
      where: { id: orderId },
      data: {
        status: normalized,
        ...(normalized === 'COLLECTED' && !order.sampleCollectedAt ? { sampleCollectedAt: new Date() } : {}),
      },
    });

    if (this.prisma.auditLog?.create && actor) {
      await this.prisma.auditLog.create({
        data: {
          hospitalId: order.hospitalId,
          branchId: order.branchId,
          userId: actor.id,
          userEmail: actor.email,
          userRole: actor.role,
          action: normalized === 'CANCELLED' ? 'CANCEL' : 'UPDATE',
          resource: 'LAB_ORDER',
          resourceId: order.id,
          details: { status: normalized, previousStatus: order.status, ...(reason ? { remarks: reason.trim() } : {}) },
        },
      });
    }

    return updated;
  }

  async enterResults(dto: EnterLabResultsDto, actor?: AuthUserDto) {
    this.assertLabStaff(actor);
    const order = await this.prisma.labOrder.findUnique({ where: { id: dto.orderId } });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) {
      assertBranchAccess(actor, order.branchId);
    }
    if (['CANCELLED', 'REJECTED'].includes(order.status)) {
      throw new ConflictException(`Cannot enter results when order is ${order.status}.`);
    }
    if (!Array.isArray(dto.results) || dto.results.length === 0) {
      throw new BadRequestException('Enter at least one measured test parameter result.');
    }

    const paramIds = dto.results.map((r) => r.testParameterId);
    const paramMetaList = this.prisma.testParameter?.findMany
      ? await this.prisma.testParameter.findMany({ where: { id: { in: paramIds } } })
      : [];
    const paramMetaMap = new Map(paramMetaList.map((p: any) => [p.id, p]));

    await this.prisma.labResult.deleteMany({ where: { labOrderId: dto.orderId } });
    const criticalResults: Array<{ parameterId: string; parameterName: string; measuredValue: string; unit: string }> = [];

    for (const r of dto.results) {
      const meta = paramMetaMap.get(r.testParameterId) as any;
      const numericVal = parseFloat(r.measuredValue);
      const refLow = meta?.referenceLow != null ? Number(meta.referenceLow) : null;
      const refHigh = meta?.referenceHigh != null ? Number(meta.referenceHigh) : null;
      const critLow = meta?.criticalLow != null ? Number(meta.criticalLow) : null;
      const critHigh = meta?.criticalHigh != null ? Number(meta.criticalHigh) : null;

      let computedCritical = Boolean(r.isCritical);
      let computedAbnormal = Boolean(r.isAbnormal);
      if (Number.isFinite(numericVal)) {
        if ((critLow != null && numericVal <= critLow) || (critHigh != null && numericVal >= critHigh)) {
          computedCritical = true;
          computedAbnormal = true;
        } else if ((refLow != null && numericVal < refLow) || (refHigh != null && numericVal > refHigh)) {
          computedAbnormal = true;
        }
      }

      const defaultRange =
        meta?.normalRangeStr ||
        (refLow != null && refHigh != null ? `${refLow} - ${refHigh}` : '');

      await this.prisma.labResult.create({
        data: {
          labOrderId: dto.orderId,
          parameterId: r.testParameterId,
          measuredValue: String(r.measuredValue).trim(),
          unit: r.unit?.trim() || meta?.unit || '',
          referenceRange: r.referenceRange?.trim() || defaultRange,
          isAbnormal: computedAbnormal,
          isCritical: computedCritical,
          remarks: r.remarks,
          technicianNotes: dto.technicianNotes?.trim() || null,
        },
      });

      if (computedCritical) {
        criticalResults.push({
          parameterId: r.testParameterId,
          parameterName: meta?.name || r.testParameterId,
          measuredValue: String(r.measuredValue).trim(),
          unit: r.unit?.trim() || meta?.unit || '',
        });
      }
    }

    const nextStatus = dto.submitForVerification === false ? 'RESULTS_ENTERED' : 'AWAITING_VERIFICATION';
    const updated = await this.prisma.labOrder.update({
      where: { id: dto.orderId },
      data: { status: nextStatus },
      include: { results: { include: { parameter: true } } },
    });

    if (this.prisma.auditLog?.create && actor) {
      await this.prisma.auditLog.create({
        data: {
          hospitalId: order.hospitalId,
          branchId: order.branchId,
          userId: actor.id,
          userEmail: actor.email,
          userRole: actor.role,
          action: 'ENTER_RESULTS',
          resource: 'LAB_ORDER',
          resourceId: order.id,
          details: { status: nextStatus, resultCount: dto.results.length },
        },
      });
    }

    if (nextStatus === 'AWAITING_VERIFICATION') {
      await this.notifyBranchLabStaff(
        order.hospitalId,
        order.branchId,
        'Report Awaiting Verification',
        `Lab order ${order.orderNumber} results are entered and awaiting pathologist/in-charge verification.`,
        'LAB_RESULT',
      );
    }

    if (criticalResults.length > 0) {
      this.realtime?.emitCriticalLabAlert(order.branchId, {
        stage: 'RESULTS_ENTERED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        patientId: order.patientId,
        status: nextStatus,
        criticalResults,
      });
    }

    return updated;
  }

  async verifyReport(orderId: string, approved: boolean, remarks?: string, actor?: AuthUserDto) {
    this.assertLabStaff(actor);
    const order = await this.prisma.labOrder.findUnique({
      where: { id: orderId },
      include: { results: { select: { id: true } } },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) assertBranchAccess(actor, order.branchId);
    if (approved && (!order.results || order.results.length === 0)) {
      throw new ConflictException('Results must be entered before pathologist verification.');
    }

    const nextStatus = approved ? 'VERIFIED' : 'VERIFICATION_REJECTED';
    const updated = await this.prisma.labOrder.update({
      where: { id: orderId },
      data: { status: nextStatus },
    });

    if (this.prisma.auditLog?.create && actor) {
      await this.prisma.auditLog.create({
        data: {
          hospitalId: order.hospitalId,
          branchId: order.branchId,
          userId: actor.id,
          userEmail: actor.email,
          userRole: actor.role,
          action: approved ? 'VERIFY' : 'VERIFY_REJECT',
          resource: 'LAB_ORDER',
          resourceId: order.id,
          details: { status: nextStatus, remarks: remarks?.trim() || null },
        },
      });
    }

    await this.notifyBranchLabStaff(
      order.hospitalId,
      order.branchId,
      approved ? 'Report Verification Approved' : 'Report Returned for Correction',
      approved
        ? `Lab order ${order.orderNumber} passed verification and is ready to publish.`
        : `Lab order ${order.orderNumber} was returned for correction${remarks?.trim() ? `: ${remarks.trim()}` : '.'}`,
      approved ? 'LAB_RESULT' : 'CRITICAL_ALERT',
    );

    return updated;
  }

  async releaseReport(orderId: string, releasedByUserId: string, actor?: AuthUserDto) {
    this.assertLabStaff(actor);
    const order = await this.prisma.labOrder.findUnique({
      where: { id: orderId },
      include: {
        results: { select: { id: true, isCritical: true } },
        patient: { select: { userId: true, firstName: true, lastName: true, uhid: true } },
      },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) {
      assertBranchAccess(actor, order.branchId);
    }
    if (!order.results || order.results.length === 0) {
      throw new ConflictException('Enter laboratory test results before publishing the report.');
    }

    const released = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.labOrder.updateMany({
        where: { id: orderId, reportReleasedAt: null },
        data: { status: 'COMPLETED', reportReleasedAt: new Date(), releasedByUserId },
      });
      if (updated.count) {
        const doctor = await tx.doctor.findUniqueOrThrow({
          where: { id: order.doctorId },
          select: { employee: { select: { userId: true } } },
        });
        const recipients: { userId: string; title: string; message: string; type: string }[] = [
          {
            userId: doctor.employee.userId,
            title: order.results.some((r) => r.isCritical) ? 'Critical Lab Report Published' : 'Lab Report Available',
            message: `Verified report for ${order.patient?.firstName || 'Patient'} ${order.patient?.lastName || ''} (${order.orderNumber}) has been published.`,
            type: order.results.some((r) => r.isCritical) ? 'CRITICAL_ALERT' : 'LAB_RESULT',
          },
        ];
        if (order.patient?.userId) {
          recipients.push({
            userId: order.patient.userId,
            title: 'Laboratory Report Published',
            message: `Your verified laboratory report (${order.orderNumber}) is now available in your Medical Records.`,
            type: 'LAB_RESULT',
          });
        }

        if (tx.notification?.createMany) {
          await tx.notification.createMany({
            data: recipients.map((r) => ({
              hospitalId: order.hospitalId,
              branchId: order.branchId,
              userId: r.userId,
              title: r.title,
              message: r.message,
              type: r.type,
            })),
          });
        } else if (tx.notification?.create) {
          for (const r of recipients) {
            await tx.notification.create({
              data: {
                hospitalId: order.hospitalId,
                branchId: order.branchId,
                userId: r.userId,
                title: r.title,
                message: r.message,
                type: r.type,
              },
            });
          }
        }

        if (tx.auditLog?.create && actor) {
          await tx.auditLog.create({
            data: {
              hospitalId: order.hospitalId,
              branchId: order.branchId,
              userId: actor.id,
              userEmail: actor.email,
              userRole: actor.role,
              action: 'PUBLISH',
              resource: 'LAB_ORDER',
              resourceId: order.id,
              details: { orderNumber: order.orderNumber },
            },
          });
        }
      }
      const result = await tx.labOrder.findUniqueOrThrow({ where: { id: orderId } });
      return { ...result, workflowStatus: 'PUBLISHED' };
    });

    if (order.results.some((r) => r.isCritical)) {
      this.realtime?.emitCriticalLabAlert(order.branchId, {
        stage: 'REPORT_RELEASED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        patientId: order.patientId,
        uhid: order.patient?.uhid,
        patientName: `${order.patient?.firstName || ''} ${order.patient?.lastName || ''}`.trim(),
        status: 'COMPLETED',
        workflowStatus: 'PUBLISHED',
      });
    }

    return released;
  }

  async amendReport(
    orderId: string,
    dto: { reason: string; results?: EnterLabResultsDto['results']; technicianNotes?: string },
    actor?: AuthUserDto,
  ) {
    this.assertLabStaff(actor);
    if (!dto?.reason?.trim()) {
      throw new BadRequestException('Enter an amendment reason before republishing a report.');
    }
    const order = await this.prisma.labOrder.findUnique({
      where: { id: orderId },
      include: {
        patient: { select: { userId: true, firstName: true, lastName: true } },
        doctor: { select: { employee: { select: { userId: true } } } },
      },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    if (actor) assertBranchAccess(actor, order.branchId);
    if (!order.reportReleasedAt) {
      throw new ConflictException('Only published reports can be amended.');
    }

    if (dto.results && dto.results.length > 0) {
      await this.enterResults({ orderId, results: dto.results, technicianNotes: dto.technicianNotes }, actor);
    }

    const updated = await this.prisma.labOrder.update({
      where: { id: orderId },
      data: {
        status: 'COMPLETED',
        reportReleasedAt: new Date(),
        ...(actor?.id ? { releasedByUserId: actor.id } : {}),
      },
    });

    if (this.prisma.auditLog?.create && actor) {
      await this.prisma.auditLog.create({
        data: {
          hospitalId: order.hospitalId,
          branchId: order.branchId,
          userId: actor.id,
          userEmail: actor.email,
          userRole: actor.role,
          action: 'AMEND',
          resource: 'LAB_ORDER',
          resourceId: order.id,
          details: { orderNumber: order.orderNumber, reason: dto.reason.trim() },
        },
      });
    }

    if (this.prisma.notification?.createMany) {
      const userIds = [order.doctor?.employee?.userId, order.patient?.userId].filter(Boolean) as string[];
      if (userIds.length > 0) {
        await this.prisma.notification.createMany({
          data: userIds.map((userId) => ({
            hospitalId: order.hospitalId,
            branchId: order.branchId,
            userId,
            title: 'Amended Laboratory Report Available',
            message: `Report ${order.orderNumber} was amended (${dto.reason.trim()}) and republished.`,
            type: 'LAB_RESULT',
          })),
        });
      }
    }

    return { ...updated, workflowStatus: 'REPORT_AMENDED' };
  }
}
