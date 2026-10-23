-- CreateEnum
CREATE TYPE "ExhibitorSfStatus" AS ENUM (
  'NOT_CONTACTED',
  'CONTACTED_NO_RESPONSE',
  'CONTACTED_NO_DECISION',
  'INTEREST',
  'INTENTION',
  'OPTION',
  'WAITLIST',
  'VAS_PURCHASED'
);

-- AlterTable
ALTER TABLE "expo_exhibitor" ADD COLUMN "sf_status" "ExhibitorSfStatus";
