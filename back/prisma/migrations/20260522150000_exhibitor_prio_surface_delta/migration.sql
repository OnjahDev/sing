-- AlterTable
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "surface_delta" DECIMAL(18,4) NOT NULL DEFAULT 0;

-- Backfill (colonnes camelCase comme dans 20260520120000_exhibitor_prio_2026_csv)
UPDATE "expo_exhibitor_prio"
SET "surface_delta" = "surfaceStandNu" - "surfaceStandNuPrec";

-- CreateIndex
CREATE INDEX "expo_exhibitor_prio_dataLakeSession_surface_delta_idx" ON "expo_exhibitor_prio"("dataLakeSession", "surface_delta" DESC);
