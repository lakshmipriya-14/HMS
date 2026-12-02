-- Phase 0 Shared Foundation Migration
-- Covers: Operation Theatre (SurgeryCase), Pharmacy Returns (MedicineReturn),
-- Radiology Pre-Scan Safety, Ambulance Live GPS Tracking, and IPD 4-Way Discharge Clearance.

-- 1. Extend InventoryMovementType enum
ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'PATIENT_RETURN';
ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'WASTAGE_DISPOSAL';

-- 2. RadiologyOrder pre-scan safety screening columns
ALTER TABLE "RadiologyOrder"
  ADD COLUMN IF NOT EXISTS "creatinineVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "creatinineValue" TEXT,
  ADD COLUMN IF NOT EXISTS "pregnancyCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "pregnancyStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "mriMetalCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "safetyNotes" TEXT,
  ADD COLUMN IF NOT EXISTS "safetyClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "safetyClearedByUserId" TEXT;

ALTER TABLE "RadiologyOrder"
  ADD CONSTRAINT "RadiologyOrder_safetyClearedByUserId_hospitalId_fkey"
  FOREIGN KEY ("safetyClearedByUserId", "hospitalId") REFERENCES "User" ("id", "hospitalId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- 3. Admission 4-way IPD discharge clearance columns
ALTER TABLE "Admission"
  ADD COLUMN IF NOT EXISTS "pharmacyCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "pharmacyClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pharmacyClearedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "labCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "labClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "labClearedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "nursingCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "nursingClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "nursingClearedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "billingCleared" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "billingClearedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "billingClearedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "gatePassNumber" TEXT;

-- 4. AmbulanceTrip live GPS & ER Red-Flag columns
ALTER TABLE "AmbulanceTrip"
  ADD COLUMN IF NOT EXISTS "currentLat" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "currentLng" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "speedKmh" INTEGER,
  ADD COLUMN IF NOT EXISTS "etaMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "lastLocationAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "erRedFlagSentAt" TIMESTAMP(3);

-- 5. SurgeryCase (Operation Theatre & WHO Safety Checklist)
CREATE TABLE "SurgeryCase" (
  "id" TEXT NOT NULL,
  "caseNumber" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "surgeonId" TEXT NOT NULL,
  "hospitalId" UUID NOT NULL,
  "branchId" TEXT NOT NULL,
  "procedureName" TEXT NOT NULL,
  "otRoom" TEXT NOT NULL,
  "scheduledDate" DATE NOT NULL,
  "scheduledTime" TEXT NOT NULL,
  "estimatedDurationMin" INTEGER NOT NULL DEFAULT 90,
  "anaesthesiaType" TEXT NOT NULL,
  "anaesthetistName" TEXT,
  "priority" TEXT NOT NULL DEFAULT 'ELECTIVE',
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "signInChecklist" JSONB,
  "timeOutChecklist" JSONB,
  "signOutChecklist" JSONB,
  "operativeFindings" TEXT,
  "implantsUsed" TEXT,
  "estimatedBloodLossMl" INTEGER,
  "pacuInstructions" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SurgeryCase_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SurgeryCase_patientId_hospitalId_fkey"
    FOREIGN KEY ("patientId", "hospitalId") REFERENCES "Patient" ("id", "hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SurgeryCase_surgeonId_hospitalId_branchId_fkey"
    FOREIGN KEY ("surgeonId", "hospitalId", "branchId") REFERENCES "Doctor" ("id", "hospitalId", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SurgeryCase_branchId_hospitalId_fkey"
    FOREIGN KEY ("branchId", "hospitalId") REFERENCES "Branch" ("id", "hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SurgeryCase_caseNumber_key" ON "SurgeryCase" ("caseNumber");
CREATE UNIQUE INDEX "SurgeryCase_id_hospitalId_branchId_key" ON "SurgeryCase" ("id", "hospitalId", "branchId");
CREATE INDEX "SurgeryCase_hospitalId_branchId_idx" ON "SurgeryCase" ("hospitalId", "branchId");
CREATE INDEX "SurgeryCase_patientId_idx" ON "SurgeryCase" ("patientId");
CREATE INDEX "SurgeryCase_surgeonId_idx" ON "SurgeryCase" ("surgeonId");
CREATE INDEX "SurgeryCase_scheduledDate_idx" ON "SurgeryCase" ("scheduledDate");

-- 6. MedicineReturn (Pharmacy Returns & Wastage Memos)
CREATE TABLE "MedicineReturn" (
  "id" TEXT NOT NULL,
  "memoNumber" TEXT NOT NULL,
  "medicineId" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "patientId" TEXT,
  "quantity" INTEGER NOT NULL,
  "returnType" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "disposition" TEXT NOT NULL,
  "recordedByUserId" TEXT NOT NULL,
  "hospitalId" UUID NOT NULL,
  "branchId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MedicineReturn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MedicineReturn_medicineId_fkey"
    FOREIGN KEY ("medicineId") REFERENCES "Medicine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MedicineReturn_batchId_hospitalId_branchId_fkey"
    FOREIGN KEY ("batchId", "hospitalId", "branchId") REFERENCES "MedicineBatch" ("id", "hospitalId", "branchId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MedicineReturn_patientId_hospitalId_fkey"
    FOREIGN KEY ("patientId", "hospitalId") REFERENCES "Patient" ("id", "hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MedicineReturn_recordedByUserId_hospitalId_fkey"
    FOREIGN KEY ("recordedByUserId", "hospitalId") REFERENCES "User" ("id", "hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MedicineReturn_branchId_hospitalId_fkey"
    FOREIGN KEY ("branchId", "hospitalId") REFERENCES "Branch" ("id", "hospitalId") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MedicineReturn_memoNumber_key" ON "MedicineReturn" ("memoNumber");
CREATE INDEX "MedicineReturn_hospitalId_branchId_idx" ON "MedicineReturn" ("hospitalId", "branchId");
CREATE INDEX "MedicineReturn_batchId_idx" ON "MedicineReturn" ("batchId");
CREATE INDEX "MedicineReturn_patientId_idx" ON "MedicineReturn" ("patientId");
