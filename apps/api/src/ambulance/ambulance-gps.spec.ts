import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { AmbulanceService } from './ambulance.service';

describe('AmbulanceService GPS Location & ER Red-Flag', () => {
  const hospitalId = 'hosp-1';
  const branchId = 'branch-1';

  const driverActor: AuthUserDto = {
    id: 'driver-user-1',
    email: 'driver@demo.uyirinai.test',
    firstName: 'Velu',
    lastName: 'Pandian',
    role: Role.AMBULANCE_DRIVER,
    roles: [Role.AMBULANCE_DRIVER],
    permissions: ['AMBULANCE:VIEW', 'AMBULANCE:UPDATE'],
    hospitalId,
    branchId,
  };

  function setup(tripOverride: Partial<any> = {}) {
    const trip = {
      id: 'trip-1',
      tripCode: 'AMB-2026-0001',
      hospitalId,
      branchId,
      status: 'EN_ROUTE_HOSPITAL',
      ambulanceId: 'amb-1',
      ...tripOverride,
    };

    const prisma: any = {
      ambulanceTrip: {
        findUnique: jest.fn().mockResolvedValue(trip),
        update: jest.fn().mockImplementation(async ({ data }) => ({
          ...trip,
          ...data,
          ambulance: { id: 'amb-1', vehicleNumber: 'TN-58-AL-1081' },
          driver: { employee: { user: { firstName: 'Velu', lastName: 'Pandian' } } },
        })),
      },
    };

    const realtime: any = {
      emitAmbulanceLocation: jest.fn(),
    };

    const service = new AmbulanceService(prisma, realtime);
    return { service, prisma, realtime };
  }

  it('persists GPS coordinates, speed, ETA, and ER red-flag timestamp and emits socket event', async () => {
    const { service, prisma, realtime } = setup();

    const updated = await service.updateTripLocation(
      'trip-1',
      {
        currentLat: 9.9325,
        currentLng: 78.131,
        speedKmh: 62.4,
        etaMinutes: 5,
        erRedFlag: true,
      },
      driverActor,
    );

    expect(prisma.ambulanceTrip.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'trip-1' },
        data: expect.objectContaining({
          currentLat: 9.9325,
          currentLng: 78.131,
          speedKmh: 62,
          etaMinutes: 5,
          lastLocationAt: expect.any(Date),
          erRedFlagSentAt: expect.any(Date),
        }),
      }),
    );

    expect(updated.currentLat).toBe(9.9325);
    expect(realtime.emitAmbulanceLocation).toHaveBeenCalledWith(
      branchId,
      expect.objectContaining({
        tripId: 'trip-1',
        tripCode: 'AMB-2026-0001',
        vehicleNumber: 'TN-58-AL-1081',
        currentLat: 9.9325,
        currentLng: 78.131,
        speedKmh: 62,
        etaMinutes: 5,
        erRedFlag: true,
      }),
    );
  });

  it('rejects out-of-range coordinates and missing trips', async () => {
    const { service, prisma } = setup();

    await expect(
      service.updateTripLocation('trip-1', { currentLat: 120, currentLng: 78.1 }, driverActor),
    ).rejects.toThrow(BadRequestException);

    prisma.ambulanceTrip.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateTripLocation('missing', { currentLat: 9.9, currentLng: 78.1 }, driverActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('enforces branch isolation for other branch actors', async () => {
    const { service } = setup({ branchId: 'branch-other' });

    await expect(
      service.updateTripLocation('trip-1', { currentLat: 9.9, currentLng: 78.1 }, driverActor),
    ).rejects.toThrow(ForbiddenException);
  });
});
