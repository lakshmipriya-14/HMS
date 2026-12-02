import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AuthUserDto } from '@multispeciality-hms/contracts';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions, Scoped } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SurgeryService } from './surgery.service';

@ApiTags('Operation Theatre & Surgery')
@Controller('surgeries')
@Scoped()
@UseGuards(RolesGuard)
export class SurgeryController {
  constructor(private readonly service: SurgeryService) {}

  @Get()
  @RequirePermissions('CONSULTATIONS:VIEW')
  @ApiOperation({ summary: 'List scheduled and completed surgery cases' })
  async list(
    @CurrentUser() actor: AuthUserDto,
    @Query('status') status?: string,
    @Query('branchId') branchId?: string,
  ) {
    const data = await this.service.list(actor, status, branchId);
    return { message: 'Surgery cases retrieved successfully', data };
  }
}
