import { Injectable } from '@nestjs/common';
import { AuthUserDto } from '@multispeciality-hms/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { resolveOperationalScope } from '../common/utils/operational-scope';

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
      orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
      include: {
        patient: {
          select: { id: true, uhid: true, firstName: true, lastName: true, gender: true, dateOfBirth: true },
        },
        surgeon: {
          include: {
            employee: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
      },
    });
  }
}
