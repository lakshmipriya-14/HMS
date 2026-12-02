import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AmbulanceService } from './ambulance.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions, Scoped } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateAmbulanceRequestDto,
  UpdateAmbulanceLocationDto,
  UpdateTripStatusDto,
  AuthUserDto,
} from '@multispeciality-hms/contracts';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('Ambulance & Emergency Dispatch')
@Controller('ambulance')
@Scoped()
@UseGuards(RolesGuard)
export class AmbulanceController {
  constructor(private service: AmbulanceService) {}

  @Get('vehicles')
  @RequirePermissions('AMBULANCE:VIEW')
  @ApiOperation({ summary: 'List ambulance fleet and real-time availability' })
  async getVehicles(
    @CurrentUser() actor?: AuthUserDto,
    @Query('branchId') branchId?: string
  ) {
    const data = await this.service.getVehicles(actor, branchId);
    return {
      message: 'Ambulance vehicles retrieved',
      data,
    };
  }

  @Get(['active', 'trips/active'])
  @RequirePermissions('AMBULANCE:VIEW')
  @ApiOperation({ summary: 'Get active emergency dispatches and trips' })
  async getActiveTrips(
    @CurrentUser() actor?: AuthUserDto,
    @Query('branchId') branchId?: string
  ) {
    const data = await this.service.getActiveTrips(actor, branchId);
    return {
      message: 'Active emergency trips retrieved',
      data,
    };
  }

  @Post('requests')
  @RequirePermissions('AMBULANCE:CREATE')
  @ApiOperation({ summary: 'Create emergency dispatch request and assign vehicle' })
  async createRequest(
    @Body() dto: CreateAmbulanceRequestDto,
    @CurrentUser() actor?: AuthUserDto
  ) {
    const data = await this.service.createEmergencyRequest(dto, actor);
    return {
      message: 'Emergency ambulance dispatched immediately',
      data,
    };
  }

  @Patch('trips/:id/status')
  @RequirePermissions('AMBULANCE:UPDATE')
  @ApiOperation({ summary: 'Update trip status from mobile driver terminal' })
  async updateTripStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTripStatusDto,
    @CurrentUser() actor?: AuthUserDto
  ) {
    const data = await this.service.updateTripStatus(id, dto, actor);
    return {
      message: 'Ambulance trip status updated',
      data,
    };
  }

  @Patch('trips/:id/location')
  @RequirePermissions('AMBULANCE:UPDATE')
  @ApiOperation({ summary: 'Update live ambulance GPS coordinates, speed, ETA, and ER red-flag status' })
  async updateTripLocation(
    @Param('id') id: string,
    @Body() dto: UpdateAmbulanceLocationDto,
    @CurrentUser() actor?: AuthUserDto
  ) {
    const data = await this.service.updateTripLocation(id, dto, actor);
    return {
      message: dto.erRedFlag
        ? 'Ambulance GPS location and ER Red-Flag alert transmitted'
        : 'Ambulance GPS location updated',
      data,
    };
  }

  @Post('vehicles')
  @RequirePermissions('AMBULANCE:CREATE')
  @ApiOperation({ summary: 'Add a new emergency ambulance vehicle to fleet' })
  async createVehicle(
    @CurrentUser() actor: AuthUserDto,
    @Body()
    dto: {
      vehicleNumber: string;
      model: string;
      type?: string;
      branchId?: string;
    }
  ) {
    const data = await this.service.createVehicle(actor, dto);
    return {
      message: 'Ambulance vehicle registered successfully',
      data,
    };
  }

  @Patch('vehicles/:id')
  @RequirePermissions('AMBULANCE:UPDATE')
  @ApiOperation({ summary: 'Update ambulance vehicle configuration' })
  async updateVehicle(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUserDto,
    @Body() dto: { model?: string; type?: string; isAvailable?: boolean }
  ) {
    const data = await this.service.updateVehicle(actor, id, dto);
    return {
      message: 'Ambulance vehicle updated successfully',
      data,
    };
  }

  @Patch('vehicles/:id/status')
  @RequirePermissions('AMBULANCE:UPDATE')
  @ApiOperation({ summary: 'Update vehicle operational availability status' })
  async updateVehicleStatus(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUserDto,
    @Body('isAvailable') isAvailable: boolean
  ) {
    const data = await this.service.updateVehicleStatus(actor, id, isAvailable);
    return {
      message: 'Ambulance availability updated',
      data,
    };
  }
}
