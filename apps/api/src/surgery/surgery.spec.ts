import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUserDto, Role } from '@multispeciality-hms/contracts';
import { SurgeryService } from './surgery.service';

describe('SurgeryService (OT & WHO Checklist Workflows)', () => {
  const hospitalId = '11111111-1111-1111-1111-111111111111';
  const branchA = 'branch-a';
  const branchB = 'branch-b';

  const doctorActor: AuthUserDto = {
    id: 'user-doc-1',
    email: 'surgeon@uyirinai.com',
    firstName: 'Senthil',
    lastName: 'Nathan',
    role: Role.DOCTOR,
    roles: [Role.DOCTOR],
    permissions: ['CONSULTATIONS:VIEW', 'CONSULTATIONS:CREATE', 'CONSULTATIONS:UPDATE'],
    hospitalId,
    branchId: branchA,
    doctorProfileId: 'doc-1',
  };

  it('scopes surgery case listing to actor hospital and branch', async () => {
    let capturedArgs: any;
    const prismaMock = {
      surgeryCase: {
        findMany: jest.fn(async (args) => {
          capturedArgs = args;
          return [];
        }),
      },
    } as any;

    const service = new SurgeryService(prismaMock);
    await service.list(doctorActor, 'SCHEDULED');

    expect(capturedArgs.where).toEqual({
      hospitalId,
      branchId: branchA,
      status: 'SCHEDULED',
    });
  });

  it('denies cross-branch listing for operational doctor', async () => {
    const prismaMock = { surgeryCase: { findMany: jest.fn() } } as any;
    const service = new SurgeryService(prismaMock);

    await expect(service.list(doctorActor, undefined, branchB)).rejects.toThrow(ForbiddenException);
  });

  it('schedules a new OT surgery case with UHID lookup and OT case number', async () => {
    let createdPayload: any;
    const prismaMock = {
      doctor: {
        findFirst: jest.fn(async () => ({
          id: 'doc-1',
          hospitalId,
          branchId: branchA,
        })),
      },
      patient: {
        findFirst: jest.fn(async () => ({
          id: 'pat-1',
          uhid: 'UYR-2026-0001',
          hospitalId,
        })),
      },
      surgeryCase: {
        count: jest.fn(async () => 4),
        create: jest.fn(async (args) => {
          createdPayload = args.data;
          return { id: 'surg-1', ...args.data };
        }),
      },
    } as any;

    const service = new SurgeryService(prismaMock);
    const result = await service.create(
      {
        patientId: 'UYR-2026-0001',
        procedureName: 'Coronary Angioplasty',
        otRoom: 'OT-1 (Cath Lab)',
        scheduledDate: '2026-12-05',
        scheduledTime: '10:00 AM',
        anaesthesiaType: 'MAC + Local',
        priority: 'URGENT',
      },
      doctorActor,
    );

    expect(createdPayload.caseNumber).toMatch(/^OT-\d{4}-0005-[0-9A-F]{4}$/);
    expect(createdPayload.patientId).toBe('pat-1');
    expect(createdPayload.surgeonId).toBe('doc-1');
    expect(createdPayload.status).toBe('SCHEDULED');
    expect(result.id).toBe('surg-1');
  });

  it('updates WHO 3-stage checklist and transitions surgery status', async () => {
    const updateMock = jest.fn(async ({ data }) => ({ id: 'surg-1', ...data }));
    const prismaMock = {
      surgeryCase: {
        findFirst: jest.fn(async () => ({
          id: 'surg-1',
          hospitalId,
          branchId: branchA,
          status: 'SCHEDULED',
        })),
        update: updateMock,
      },
    } as any;

    const service = new SurgeryService(prismaMock);
    const res = await service.updateWhoChecklist(
      'surg-1',
      { stage: 'SIGN_IN', checklist: { identityConfirmed: true, siteMarked: true } },
      doctorActor,
    );

    expect(updateMock).toHaveBeenCalled();
    expect(res.status).toBe('SIGN_IN_DONE');
  });

  it('rejects WHO checklist update when surgery belongs to another branch', async () => {
    const prismaMock = {
      surgeryCase: {
        findFirst: jest.fn(async () => null),
      },
    } as any;

    const service = new SurgeryService(prismaMock);
    await expect(
      service.updateWhoChecklist('surg-other', { stage: 'TIME_OUT', checklist: { teamIntro: true } }, doctorActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('records post-operative note and marks surgery COMPLETED', async () => {
    const updateMock = jest.fn(async ({ data }) => ({ id: 'surg-1', ...data }));
    const prismaMock = {
      surgeryCase: {
        findFirst: jest.fn(async () => ({
          id: 'surg-1',
          hospitalId,
          branchId: branchA,
          status: 'POST_OP_DONE',
        })),
        update: updateMock,
      },
    } as any;

    const service = new SurgeryService(prismaMock);
    const res = await service.recordPostOp(
      'surg-1',
      {
        operativeFindings: 'TIMI III flow restored.',
        implantsUsed: 'DES 3.0x18mm',
        estimatedBloodLossMl: 30,
        pacuInstructions: '24h telemetry monitoring.',
      },
      doctorActor,
    );

    expect(res.status).toBe('COMPLETED');
    expect(res.estimatedBloodLossMl).toBe(30);
    expect(res.completedAt).toBeInstanceOf(Date);
  });
});
