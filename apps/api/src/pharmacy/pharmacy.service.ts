import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { InventoryMovementType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdjustStockDto,
  AuthUserDto,
  CreateMedicineReturnDto,
  DispensePrescriptionDto,
  Role,
} from '@multispeciality-hms/contracts';
import { resolveOperationalScope, assertBranchAccess } from '../common/utils/operational-scope';

@Injectable()
export class PharmacyService {
  constructor(private prisma: PrismaService) {}

  async adjustStock(dto: AdjustStockDto, userId?: string, actor?: AuthUserDto) {
    return this.prisma.$transaction(async (tx) => {
      const medicine = await tx.medicine.findUnique({
        where: { id: dto.medicineId },
      });
      if (!medicine) throw new NotFoundException('Medicine not found');

      if (dto.batchId) {
        const batch = await tx.medicineBatch.findUnique({
          where: { id: dto.batchId },
        });
        if (batch) {
          const newQty = Math.max(0, batch.quantity + dto.quantityChange);
          await tx.medicineBatch.update({
            where: { id: dto.batchId },
            data: { quantity: newQty },
          });
        }
      }

      return tx.medicine.update({
        where: { id: dto.medicineId },
        data: { currentStock: { increment: dto.quantityChange } },
        include: { batches: true },
      });
    });
  }

  async getMedicines(actor?: AuthUserDto, search?: string, branchId?: string) {
    const where: any = { isActive: true };
    if (search) {
      where.OR = [
        { brandName: { contains: search, mode: 'insensitive' } },
        { genericName: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const batchWhere: any = { quantity: { gt: 0 } };
    if (actor) {
      const scope = resolveOperationalScope(actor, branchId);
      if (scope.branchId) batchWhere.branchId = scope.branchId;
    } else if (branchId) {
      batchWhere.branchId = branchId;
    }

    return this.prisma.medicine.findMany({
      where,
      include: {
        batches: {
          where: batchWhere,
          orderBy: { expiryDate: 'asc' },
        },
      },
      orderBy: { brandName: 'asc' },
    });
  }

  async getDispenseQueue(actor?: AuthUserDto, branchId?: string) {
    const where: any = { dispensingStatus: { in: ['PENDING', 'PARTIALLY_DISPENSED'] } };
    if (actor) {
      const scope = resolveOperationalScope(actor, branchId);
      where.hospitalId = scope.hospitalId;
      if (scope.branchId) {
        where.branchId = scope.branchId;
      }
    } else if (branchId) {
      where.branchId = branchId;
    }

    return this.prisma.prescription.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        patient: { select: { id: true, uhid: true, firstName: true, lastName: true, phone: true, allergies: true, dateOfBirth: true, gender: true } },
        doctor: {
          include: {
            department: { select: { name: true } },
            employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
        consultation: { select: { appointment: { select: { tokenNumber: true } } } },
        items: {
          include: {
            medicine: {
              include: {
                batches: {
                  where: { quantity: { gt: 0 }, ...(where.branchId ? { branchId: where.branchId } : {}) },
                  orderBy: { expiryDate: 'asc' },
                },
              },
            },
          },
        },
      },
    });
  }

  async dispense(prescriptionId: string, dto: DispensePrescriptionDto, pharmacistId: string, actor?: AuthUserDto) {
    return this.prisma.$transaction(async (tx) => {
      const prescription = await tx.prescription.findUnique({
        where: { id: prescriptionId },
      });
      if (!prescription) throw new NotFoundException('Prescription not found');

      if (actor && actor.role !== Role.PHARMACIST && actor.role !== Role.SUPER_ADMIN && prescription.branchId) {
        assertBranchAccess(actor, prescription.branchId);
      }

      for (const item of dto.items) {
        // Check batch availability
        const batch = await tx.medicineBatch.findUnique({
          where: { id: item.batchId },
          include: { medicine: true },
        });

        if (!batch || batch.quantity < item.dispensedQuantity) {
          throw new BadRequestException(
            `Insufficient stock for ${batch?.medicine?.brandName || 'medicine batch'}`
          );
        }

        if (batch.branchId !== prescription.branchId) {
          throw new BadRequestException('Selected medicine batch belongs to another branch');
        }

        // Deduct batch stock
        await tx.medicineBatch.update({
          where: { id: item.batchId },
          data: { quantity: { decrement: item.dispensedQuantity } },
        });

        // Deduct medicine total stock
        await tx.medicine.update({
          where: { id: batch.medicineId },
          data: { currentStock: { decrement: item.dispensedQuantity } },
        });

        // Record dispensing transaction
        await tx.dispensingRecord.create({
          data: {
            prescriptionId,
            batchId: item.batchId,
            dispensedQuantity: item.dispensedQuantity,
            pharmacistUserId: pharmacistId,
            hospitalId: prescription.hospitalId,
            branchId: prescription.branchId,
          },
        });

        // Update prescription item dispensed count
        await tx.prescriptionItem.update({
          where: { id: item.prescriptionItemId },
          data: { dispensedQuantity: { increment: item.dispensedQuantity } },
        });
      }

      // Mark prescription as DISPENSED
      return tx.prescription.update({
        where: { id: prescriptionId },
        data: { dispensingStatus: 'DISPENSED' },
        include: { items: true },
      });
    });
  }

  async getLowStockAlerts(actor?: AuthUserDto, branchId?: string) {
    let batchFilter: any = undefined;
    if (actor) {
      const scope = resolveOperationalScope(actor, branchId);
      if (scope.branchId) batchFilter = { branchId: scope.branchId };
    } else if (branchId) {
      batchFilter = { branchId };
    }

    return this.prisma.medicine.findMany({
      where: {
        currentStock: { lte: 50 },
        ...(batchFilter ? { batches: { some: batchFilter } } : {}),
      },
      include: {
        batches: {
          where: batchFilter,
          orderBy: { expiryDate: 'asc' },
        },
      },
    });
  }

  async getExpiryAlerts(actor?: AuthUserDto, branchId?: string) {
    const next90Days = new Date();
    next90Days.setDate(next90Days.getDate() + 90);

    const where: any = {
      expiryDate: { lte: next90Days },
      quantity: { gt: 0 },
    };
    if (actor) {
      const scope = resolveOperationalScope(actor, branchId);
      if (scope.branchId) where.branchId = scope.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    return this.prisma.medicineBatch.findMany({
      where,
      include: { medicine: true },
      orderBy: { expiryDate: 'asc' },
    });
  }

  async createMedicine(
    actor: AuthUserDto,
    dto: {
      code?: string;
      brandName: string;
      genericName: string;
      category: string;
      strength: string;
      dosageForm: string;
      manufacturer: string;
      unitPrice: number;
      reorderLevel?: number;
      initialStock?: number;
      batchNumber?: string;
      expiryDate?: string;
      branchId?: string;
    }
  ) {
    const scope = resolveOperationalScope(actor, dto.branchId);
    const code = dto.code || `MED-${Date.now().toString(36).toUpperCase()}`;

    const medicine = await this.prisma.medicine.create({
      data: {
        code,
        brandName: dto.brandName,
        genericName: dto.genericName,
        category: dto.category,
        strength: dto.strength,
        dosageForm: dto.dosageForm,
        manufacturer: dto.manufacturer,
        unitPrice: dto.unitPrice,
        reorderLevel: dto.reorderLevel ?? 20,
        currentStock: dto.initialStock ?? 0,
        isActive: true,
        ...(dto.initialStock && dto.initialStock > 0 && scope.branchId
          ? {
              batches: {
                create: {
                  batchNumber: dto.batchNumber || `BAT-${Date.now().toString(36).toUpperCase()}`,
                  quantity: dto.initialStock,
                  expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
                  purchasePrice: dto.unitPrice * 0.7,
                  sellingPrice: dto.unitPrice,
                  hospitalId: scope.hospitalId,
                  branchId: scope.branchId,
                },
              },
            }
          : {}),
      },
      include: { batches: true },
    });

    await this.prisma.auditLog.create({
      data: {
        hospitalId: scope.hospitalId,
        branchId: scope.branchId,
        userId: actor.id,
        userEmail: actor.email || 'hospital_admin@demo.uyirinai.test',
        userRole: actor.role,
        action: 'CREATE',
        resource: 'PHARMACY_MEDICINE',
        resourceId: medicine.id,
        details: { code: medicine.code, brandName: medicine.brandName },
      },
    });

    return medicine;
  }

  async updateMedicine(
    actor: AuthUserDto,
    id: string,
    dto: {
      brandName?: string;
      genericName?: string;
      category?: string;
      strength?: string;
      dosageForm?: string;
      manufacturer?: string;
      unitPrice?: number;
      reorderLevel?: number;
    }
  ) {
    const scope = resolveOperationalScope(actor);
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Medicine not found');

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: {
        ...(dto.brandName ? { brandName: dto.brandName } : {}),
        ...(dto.genericName ? { genericName: dto.genericName } : {}),
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.strength ? { strength: dto.strength } : {}),
        ...(dto.dosageForm ? { dosageForm: dto.dosageForm } : {}),
        ...(dto.manufacturer ? { manufacturer: dto.manufacturer } : {}),
        ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
        ...(dto.reorderLevel !== undefined ? { reorderLevel: dto.reorderLevel } : {}),
      },
      include: { batches: true },
    });

    await this.prisma.auditLog.create({
      data: {
        hospitalId: scope.hospitalId,
        branchId: scope.branchId,
        userId: actor.id,
        userEmail: actor.email || 'hospital_admin@demo.uyirinai.test',
        userRole: actor.role,
        action: 'UPDATE',
        resource: 'PHARMACY_MEDICINE',
        resourceId: id,
        details: dto,
      },
    });

    return updated;
  }

  async toggleMedicineStatus(actor: AuthUserDto, id: string) {
    const scope = resolveOperationalScope(actor);
    const existing = await this.prisma.medicine.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Medicine not found');

    const updated = await this.prisma.medicine.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });

    await this.prisma.auditLog.create({
      data: {
        hospitalId: scope.hospitalId,
        branchId: scope.branchId,
        userId: actor.id,
        userEmail: actor.email || 'hospital_admin@demo.uyirinai.test',
        userRole: actor.role,
        action: updated.isActive ? 'ACTIVATE' : 'DEACTIVATE',
        resource: 'PHARMACY_MEDICINE',
        resourceId: id,
        details: { isActive: updated.isActive },
      },
    });

    return updated;
  }

  async addBatch(
    actor: AuthUserDto,
    medicineId: string,
    dto: {
      batchNumber: string;
      quantity: number;
      expiryDate: string;
      costPrice?: number;
      sellingPrice?: number;
      branchId?: string;
    }
  ) {
    const scope = resolveOperationalScope(actor, dto.branchId);
    if (!scope.branchId) throw new BadRequestException('Branch scope required for medicine batch');

    const medicine = await this.prisma.medicine.findUnique({ where: { id: medicineId } });
    if (!medicine) throw new NotFoundException('Medicine not found');

    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.medicineBatch.create({
        data: {
          medicineId,
          batchNumber: dto.batchNumber,
          quantity: dto.quantity,
          expiryDate: new Date(dto.expiryDate),
          purchasePrice: dto.costPrice ?? (Number(medicine.unitPrice) * 0.7),
          sellingPrice: dto.sellingPrice ?? Number(medicine.unitPrice),
          hospitalId: scope.hospitalId,
          branchId: scope.branchId!,
        },
      });

      await tx.medicine.update({
        where: { id: medicineId },
        data: { currentStock: { increment: dto.quantity } },
      });

      await tx.auditLog.create({
        data: {
          hospitalId: scope.hospitalId,
          branchId: scope.branchId,
          userId: actor.id,
          userEmail: actor.email || 'hospital_admin@demo.uyirinai.test',
          userRole: actor.role,
          action: 'CREATE',
          resource: 'MEDICINE_BATCH',
          resourceId: batch.id,
          details: { batchNumber: batch.batchNumber, quantity: dto.quantity },
        },
      });

      return batch;
    });
  }

  async getInventoryMovements(actor: AuthUserDto, branchId?: string) {
    const scope = resolveOperationalScope(actor, branchId);
    return this.prisma.inventoryMovement.findMany({
      where: {
        hospitalId: scope.hospitalId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
      include: {
        medicine: true,
        batch: true,
      },
      orderBy: { id: 'desc' },
      take: 50,
    });
  }

  async getReturns(actor: AuthUserDto, branchId?: string) {
    const scope = resolveOperationalScope(actor, branchId);
    return this.prisma.medicineReturn.findMany({
      where: {
        hospitalId: scope.hospitalId,
        ...(scope.branchId ? { branchId: scope.branchId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        medicine: {
          select: {
            id: true,
            code: true,
            brandName: true,
            genericName: true,
            strength: true,
            dosageForm: true,
          },
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
            expiryDate: true,
            quantity: true,
          },
        },
        patient: {
          select: {
            id: true,
            uhid: true,
            firstName: true,
            lastName: true,
          },
        },
        recordedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      take: 100,
    });
  }

  async recordReturn(dto: CreateMedicineReturnDto, actor: AuthUserDto) {
    if (!dto?.medicineId?.trim() || !dto?.batchId?.trim() || !dto?.reason?.trim()) {
      throw new BadRequestException('Medicine ID, batch ID, and reason are required.');
    }
    if (!Number.isInteger(dto.quantity) || dto.quantity <= 0) {
      throw new BadRequestException('Quantity must be a positive whole number.');
    }
    if (!['PATIENT_RETURN', 'EXPIRED_WASTAGE', 'DAMAGED_DISPOSAL'].includes(dto.returnType)) {
      throw new BadRequestException('Invalid return type.');
    }
    if (!['QUARANTINE', 'BIO_WASTE_INCINERATION', 'VENDOR_CREDIT', 'RESTOCKED'].includes(dto.disposition)) {
      throw new BadRequestException('Invalid return disposition.');
    }
    if (dto.returnType !== 'PATIENT_RETURN' && dto.disposition === 'RESTOCKED') {
      throw new BadRequestException('Expired or damaged stock cannot be restocked.');
    }

    const scope = resolveOperationalScope(actor);

    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.medicineBatch.findUnique({
        where: { id: dto.batchId.trim() },
        include: { medicine: true },
      });
      if (!batch) {
        throw new NotFoundException('Medicine batch not found.');
      }
      if (batch.medicineId !== dto.medicineId.trim()) {
        throw new BadRequestException('Selected batch does not belong to the specified medicine.');
      }
      if (batch.hospitalId !== scope.hospitalId || (scope.branchId && batch.branchId !== scope.branchId)) {
        throw new ForbiddenException('Medicine batch does not belong to your hospital branch.');
      }

      let resolvedPatientId: string | undefined;
      if (dto.patientId?.trim()) {
        const patientKey = dto.patientId.trim();
        const patient = await tx.patient.findFirst({
          where: {
            hospitalId: scope.hospitalId,
            OR: [{ id: patientKey }, { uhid: patientKey }],
          },
          select: { id: true },
        });
        if (!patient) {
          throw new NotFoundException('Patient record not found in this hospital.');
        }
        resolvedPatientId = patient.id;
      }

      let stockDelta = 0;
      let movementType: InventoryMovementType = InventoryMovementType.PATIENT_RETURN;

      if (dto.returnType === 'PATIENT_RETURN') {
        movementType = InventoryMovementType.PATIENT_RETURN;
        if (dto.disposition === 'RESTOCKED') {
          stockDelta = dto.quantity;
        }
      } else {
        movementType = InventoryMovementType.WASTAGE_DISPOSAL;
        if (batch.quantity < dto.quantity) {
          throw new BadRequestException(
            `Insufficient batch quantity (${batch.quantity} available) for wastage disposal.`
          );
        }
        stockDelta = -dto.quantity;
      }

      const year = new Date().getFullYear();
      const count = await tx.medicineReturn.count();
      const memoNumber = `MEMO-${year}-${String(count + 1).padStart(4, '0')}`;

      const medicineReturn = await tx.medicineReturn.create({
        data: {
          memoNumber,
          medicineId: batch.medicineId,
          batchId: batch.id,
          patientId: resolvedPatientId,
          quantity: dto.quantity,
          returnType: dto.returnType,
          reason: dto.reason.trim(),
          disposition: dto.disposition,
          recordedByUserId: actor.id,
          hospitalId: batch.hospitalId,
          branchId: batch.branchId,
        },
        include: {
          medicine: {
            select: {
              id: true,
              code: true,
              brandName: true,
              genericName: true,
              strength: true,
              dosageForm: true,
            },
          },
          batch: {
            select: {
              id: true,
              batchNumber: true,
              expiryDate: true,
              quantity: true,
            },
          },
          patient: {
            select: {
              id: true,
              uhid: true,
              firstName: true,
              lastName: true,
            },
          },
          recordedBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      if (stockDelta !== 0) {
        await tx.medicineBatch.update({
          where: { id: batch.id },
          data: { quantity: { increment: stockDelta } },
        });
        await tx.medicine.update({
          where: { id: batch.medicineId },
          data: { currentStock: { increment: stockDelta } },
        });
      }

      const requestFingerprint = createHash('sha256')
        .update(
          JSON.stringify({
            actorId: actor.id,
            memoNumber,
            medicineId: batch.medicineId,
            batchId: batch.id,
            patientId: resolvedPatientId || null,
            returnType: dto.returnType,
            disposition: dto.disposition,
            quantity: dto.quantity,
            reason: dto.reason.trim(),
          })
        )
        .digest('hex');

      await tx.inventoryMovement.create({
        data: {
          hospitalId: batch.hospitalId,
          branchId: batch.branchId,
          batchId: batch.id,
          medicineId: batch.medicineId,
          movementType,
          quantityDelta: stockDelta,
          idempotencyKey: `RET-${medicineReturn.id}`,
          requestFingerprint,
          performedByUserId: actor.id,
        },
      });

      return medicineReturn;
    });
  }
}
