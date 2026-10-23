-- CreateEnum
CREATE TYPE "ProspectionState" AS ENUM ('NOT_CONTACTED', 'CONTACTED_NO_RESPONSE', 'CONTACTED_NO_DECISION', 'INTEREST', 'INTENTION', 'OPTION', 'WAITLIST', 'INSCRIT_ENREGISTRE');

-- AlterTable
ALTER TABLE "expo_exhibitor" ADD COLUMN     "prospection_state" "ProspectionState",
ADD COLUMN     "requested_surface_sqm" DECIMAL(18,4);
