import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserDto,
  CompletePostOpNoteDto,
  CreateSurgeryCaseDto,
  UpdateWhoChecklistDto,
} from '@multispeciality-hms/contracts';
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

  @Post()
  @RequirePermissions('CONSULTATIONS:CREATE')
  @ApiOperation({ summary: 'Schedule an operation theatre surgery case' })
  async create(@Body() dto: CreateSurgeryCaseDto, @CurrentUser() actor: AuthUserDto) {
    const data = await this.service.create(dto, actor);
    return { message: 'OT surgery case scheduled successfully', data };
  }

  @Patch(':id/who-checklist')
  @RequirePermissions('CONSULTATIONS:UPDATE')
  @ApiOperation({ summary: 'Update WHO 3-stage surgical safety checklist' })
  async updateWhoChecklist(
    @Param('id') id: string,
    @Body() dto: UpdateWhoChecklistDto,
    @CurrentUser() actor: AuthUserDto,
  ) {
    const data = await this.service.updateWhoChecklist(id, dto, actor);
    return { message: 'WHO surgical safety checklist updated', data };
  }

  @Patch(':id/post-op')
  @RequirePermissions('CONSULTATIONS:UPDATE')
  @ApiOperation({ summary: 'Record post-operative clinical findings and PACU directives' })
  async recordPostOp(
    @Param('id') id: string,
    @Body() dto: CompletePostOpNoteDto,
    @CurrentUser() actor: AuthUserDto,
  ) {
    const data = await this.service.recordPostOp(id, dto, actor);
    return { message: 'Post-operative note recorded and surgery completed', data };
  }
}
