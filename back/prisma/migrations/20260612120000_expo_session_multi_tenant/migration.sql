-- Multi-tenant v2 : table de référence expo_session + FK session_id sur les tables métier.

-- 1. Table expo_session
CREATE TABLE "expo_session" (
    "id" TEXT NOT NULL,
    "data_lake_session_label" TEXT NOT NULL,
    "code_analytique" TEXT NOT NULL,
    "salon_name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "display_name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "previous_session_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_session_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_session_data_lake_session_label_key" ON "expo_session"("data_lake_session_label");

ALTER TABLE "expo_session" ADD CONSTRAINT "expo_session_previous_session_id_fkey"
    FOREIGN KEY ("previous_session_id") REFERENCES "expo_session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Aucune session salon n'est hardcodée ici : les sessions (ex. SILMO Paris 2026)
-- sont créées via `npm run data:create-session`, qui provisionne aussi
-- taxonomy + groupes. La table reste donc vide après un `db:reset`.

-- 2. expo_session_commercial_objective : session (label) -> session_id (slug)
ALTER TABLE "expo_session_commercial_objective" ADD COLUMN "session_id" TEXT;

UPDATE "expo_session_commercial_objective" sco
SET "session_id" = es."id"
FROM "expo_session" es
WHERE sco."session" = es."data_lake_session_label";

UPDATE "expo_session_commercial_objective"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

ALTER TABLE "expo_session_commercial_objective" DROP CONSTRAINT "expo_session_commercial_objective_pkey";
ALTER TABLE "expo_session_commercial_objective" DROP COLUMN "session";
ALTER TABLE "expo_session_commercial_objective" ALTER COLUMN "session_id" SET NOT NULL;
ALTER TABLE "expo_session_commercial_objective" ADD CONSTRAINT "expo_session_commercial_objective_pkey" PRIMARY KEY ("session_id");
ALTER TABLE "expo_session_commercial_objective" ADD CONSTRAINT "expo_session_commercial_objective_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. expo_salesperson_commercial_objective
ALTER TABLE "expo_salesperson_commercial_objective" ADD COLUMN "session_id" TEXT;

UPDATE "expo_salesperson_commercial_objective" sco
SET "session_id" = es."id"
FROM "expo_session" es
WHERE sco."session" = es."data_lake_session_label";

UPDATE "expo_salesperson_commercial_objective"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

ALTER TABLE "expo_salesperson_commercial_objective" DROP CONSTRAINT "expo_salesperson_commercial_objective_pkey";
ALTER TABLE "expo_salesperson_commercial_objective" DROP COLUMN "session";
ALTER TABLE "expo_salesperson_commercial_objective" ALTER COLUMN "session_id" SET NOT NULL;
ALTER TABLE "expo_salesperson_commercial_objective" ADD CONSTRAINT "expo_salesperson_commercial_objective_pkey" PRIMARY KEY ("session_id", "salespersonId");
ALTER TABLE "expo_salesperson_commercial_objective" ADD CONSTRAINT "expo_salesperson_commercial_objective_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. expo_exhibitor_prio
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN "session_id" TEXT;

UPDATE "expo_exhibitor_prio" ep
SET "session_id" = es."id"
FROM "expo_session" es
WHERE ep."dataLakeSession" = es."data_lake_session_label";

UPDATE "expo_exhibitor_prio"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

DROP INDEX IF EXISTS "expo_exhibitor_prio_dataLakeSession_companyName_key";
DROP INDEX IF EXISTS "expo_exhibitor_prio_dataLakeSession_exhibitorId_idx";
DROP INDEX IF EXISTS "expo_exhibitor_prio_dataLakeSession_surface_delta_idx";

ALTER TABLE "expo_exhibitor_prio" DROP COLUMN "dataLakeSession";
ALTER TABLE "expo_exhibitor_prio" ALTER COLUMN "session_id" SET NOT NULL;

CREATE UNIQUE INDEX "expo_exhibitor_prio_session_id_companyName_key" ON "expo_exhibitor_prio"("session_id", "companyName");
CREATE INDEX "expo_exhibitor_prio_session_id_exhibitorId_idx" ON "expo_exhibitor_prio"("session_id", "exhibitorId");
CREATE INDEX "expo_exhibitor_prio_session_id_surface_delta_idx" ON "expo_exhibitor_prio"("session_id", "surface_delta" DESC);

ALTER TABLE "expo_exhibitor_prio" ADD CONSTRAINT "expo_exhibitor_prio_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. expo_product_score_generation
ALTER TABLE "expo_product_score_generation" ADD COLUMN "session_id" TEXT;

UPDATE "expo_product_score_generation" psg
SET "session_id" = es."id"
FROM "expo_session" es
WHERE psg."dataLakeSession" = es."data_lake_session_label";

UPDATE "expo_product_score_generation"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL OR "session_id" = '';

ALTER TABLE "expo_product_score_generation" DROP COLUMN "dataLakeSession";
ALTER TABLE "expo_product_score_generation" ALTER COLUMN "session_id" SET NOT NULL;

CREATE INDEX "expo_product_score_generation_session_id_idx" ON "expo_product_score_generation"("session_id");

ALTER TABLE "expo_product_score_generation" ADD CONSTRAINT "expo_product_score_generation_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. expo_sf_task_sync_run
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "session_id" TEXT;

UPDATE "expo_sf_task_sync_run" r
SET "session_id" = es."id"
FROM "expo_session" es
WHERE r."dataLakeSession" = es."data_lake_session_label";

UPDATE "expo_sf_task_sync_run"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

ALTER TABLE "expo_sf_task_sync_run" DROP COLUMN "dataLakeSession";
ALTER TABLE "expo_sf_task_sync_run" ALTER COLUMN "session_id" SET NOT NULL;

CREATE INDEX "expo_sf_task_sync_run_session_id_idx" ON "expo_sf_task_sync_run"("session_id");

ALTER TABLE "expo_sf_task_sync_run" ADD CONSTRAINT "expo_sf_task_sync_run_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 7. expo_vas_budget_tier_product_rollup
ALTER TABLE "expo_vas_budget_tier_product_rollup" ADD COLUMN "session_id" TEXT;

UPDATE "expo_vas_budget_tier_product_rollup" r
SET "session_id" = es."id"
FROM "expo_session" es
WHERE r."dataLakeSession" = es."data_lake_session_label";

UPDATE "expo_vas_budget_tier_product_rollup"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

DROP INDEX IF EXISTS "expo_vas_budget_tier_product_rollup_dataLakeSession_budgetTier_idx";
DROP INDEX IF EXISTS "expo_vas_budget_tier_product_rollup_dataLakeSession_marketingCode_idx";
DROP INDEX IF EXISTS "expo_vas_budget_tier_product_rollup_dataLakeSession_catalogProductId_idx";

ALTER TABLE "expo_vas_budget_tier_product_rollup" DROP COLUMN "dataLakeSession";
ALTER TABLE "expo_vas_budget_tier_product_rollup" ALTER COLUMN "session_id" SET NOT NULL;

CREATE INDEX "expo_vas_budget_tier_product_rollup_session_id_budgetTier_idx" ON "expo_vas_budget_tier_product_rollup"("session_id", "budgetTier");
CREATE INDEX "expo_vas_budget_tier_product_rollup_session_id_marketingCode_idx" ON "expo_vas_budget_tier_product_rollup"("session_id", "marketingCode");
CREATE INDEX "expo_vas_budget_tier_product_rollup_session_id_catalogProductId_idx" ON "expo_vas_budget_tier_product_rollup"("session_id", "catalogProductId");

ALTER TABLE "expo_vas_budget_tier_product_rollup" ADD CONSTRAINT "expo_vas_budget_tier_product_rollup_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. expo_vas_budget_tier_fidelity_stat
ALTER TABLE "expo_vas_budget_tier_fidelity_stat" ADD COLUMN "session_id" TEXT;

UPDATE "expo_vas_budget_tier_fidelity_stat" r
SET "session_id" = es."id"
FROM "expo_session" es
WHERE r."dataLakeSession" = es."data_lake_session_label";

UPDATE "expo_vas_budget_tier_fidelity_stat"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

DROP INDEX IF EXISTS "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_fidelityLabel_key";
DROP INDEX IF EXISTS "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_idx";

ALTER TABLE "expo_vas_budget_tier_fidelity_stat" DROP COLUMN "dataLakeSession";
ALTER TABLE "expo_vas_budget_tier_fidelity_stat" ALTER COLUMN "session_id" SET NOT NULL;

CREATE UNIQUE INDEX "expo_vas_budget_tier_fidelity_stat_session_id_budgetTier_fidelityLabel_key"
    ON "expo_vas_budget_tier_fidelity_stat"("session_id", "budgetTier", "fidelityLabel");
CREATE INDEX "expo_vas_budget_tier_fidelity_stat_session_id_budgetTier_idx"
    ON "expo_vas_budget_tier_fidelity_stat"("session_id", "budgetTier");

ALTER TABLE "expo_vas_budget_tier_fidelity_stat" ADD CONSTRAINT "expo_vas_budget_tier_fidelity_stat_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. expo_exhibitor
ALTER TABLE "expo_exhibitor" ADD COLUMN "session_id" TEXT;
UPDATE "expo_exhibitor" SET "session_id" = 'silmo-paris-2026' WHERE "session_id" IS NULL;
ALTER TABLE "expo_exhibitor" ALTER COLUMN "session_id" SET NOT NULL;
CREATE INDEX "expo_exhibitor_session_id_idx" ON "expo_exhibitor"("session_id");
ALTER TABLE "expo_exhibitor" ADD CONSTRAINT "expo_exhibitor_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 10. expo_product_group
ALTER TABLE "expo_product_group" ADD COLUMN "session_id" TEXT;
UPDATE "expo_product_group" SET "session_id" = 'silmo-paris-2026' WHERE "session_id" IS NULL;
ALTER TABLE "expo_product_group" ALTER COLUMN "session_id" SET NOT NULL;
DROP INDEX IF EXISTS "expo_product_group_key_key";
CREATE UNIQUE INDEX "expo_product_group_session_id_key_key" ON "expo_product_group"("session_id", "key");
CREATE INDEX "expo_product_group_session_id_idx" ON "expo_product_group"("session_id");
ALTER TABLE "expo_product_group" ADD CONSTRAINT "expo_product_group_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 11. expo_product
ALTER TABLE "expo_product" ADD COLUMN "session_id" TEXT;
UPDATE "expo_product" SET "session_id" = 'silmo-paris-2026' WHERE "session_id" IS NULL;
ALTER TABLE "expo_product" ALTER COLUMN "session_id" SET NOT NULL;
DROP INDEX IF EXISTS "expo_product_code_key";
CREATE UNIQUE INDEX "expo_product_session_id_code_key" ON "expo_product"("session_id", "code");
CREATE INDEX "expo_product_session_id_idx" ON "expo_product"("session_id");
ALTER TABLE "expo_product" ADD CONSTRAINT "expo_product_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 12. expo_product_catalog_setting
ALTER TABLE "expo_product_catalog_setting" ADD COLUMN "session_id" TEXT;
UPDATE "expo_product_catalog_setting" pcs
SET "session_id" = p."session_id"
FROM "expo_product" p
WHERE pcs."productId" = p."id";
UPDATE "expo_product_catalog_setting"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;
ALTER TABLE "expo_product_catalog_setting" ALTER COLUMN "session_id" SET NOT NULL;
CREATE INDEX "expo_product_catalog_setting_session_id_idx" ON "expo_product_catalog_setting"("session_id");
ALTER TABLE "expo_product_catalog_setting" ADD CONSTRAINT "expo_product_catalog_setting_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 13. expo_reco_job
ALTER TABLE "expo_reco_job" ADD COLUMN "session_id" TEXT;
UPDATE "expo_reco_job" SET "session_id" = 'silmo-paris-2026' WHERE "session_id" IS NULL;
ALTER TABLE "expo_reco_job" ALTER COLUMN "session_id" SET NOT NULL;
CREATE INDEX "expo_reco_job_session_id_idx" ON "expo_reco_job"("session_id");
ALTER TABLE "expo_reco_job" ADD CONSTRAINT "expo_reco_job_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
