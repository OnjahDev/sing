-- Refonte colonnes prio exposants (nouveau CSV 2026-05-19).
ALTER TABLE "expo_exhibitor_prio" DROP COLUMN IF EXISTS "quartileCaNonVas";
ALTER TABLE "expo_exhibitor_prio" DROP COLUMN IF EXISTS "missingVasPotential";
ALTER TABLE "expo_exhibitor_prio" DROP COLUMN IF EXISTS "caNonVasPrevious";
ALTER TABLE "expo_exhibitor_prio" DROP COLUMN IF EXISTS "caVas25";
ALTER TABLE "expo_exhibitor_prio" DROP COLUMN IF EXISTS "caVas26";

ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "caHorsVas" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "caVas" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "surfaceStandNu" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "surfaceStandNuPrec" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "caHorsVasPrec" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "caVasPrec" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "anneeParticipationPrec" INTEGER;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "potentielVas" DECIMAL(18, 4) NOT NULL DEFAULT 0;
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "incrementVas" DECIMAL(18, 4) NOT NULL DEFAULT 0;

-- Table vidée puis réimportée par data:import ; on supprime les lignes legacy.
DELETE FROM "expo_exhibitor_prio";
