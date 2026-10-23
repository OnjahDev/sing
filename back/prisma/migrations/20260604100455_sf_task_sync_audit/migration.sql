-- NOTE : drift connu retiré (DROP INDEX "expo_exhibitor_search_document_idx" + surface_delta
-- DROP DEFAULT) que `migrate dev` régénère en parasite — l'index GIN tsvector est géré hors
-- schéma (migration 20260522120000_exhibitor_search_document_gin) et `searchDocument` est
-- Unsupported("tsvector"). On ne garde que les tables d'audit de synchro Salesforce.

-- CreateTable
CREATE TABLE "expo_sf_task_sync_run" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "recoJobId" TEXT,
    "productScoreGenerationId" TEXT,
    "dataLakeSession" TEXT NOT NULL,
    "dryRun" BOOLEAN NOT NULL DEFAULT false,
    "exhibitorCount" INTEGER NOT NULL DEFAULT 0,
    "created" INTEGER NOT NULL DEFAULT 0,
    "updated" INTEGER NOT NULL DEFAULT 0,
    "unchanged" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "expo_sf_task_sync_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_sf_task_sync_run_item" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "sfTaskId" TEXT,
    "ownerEmail" TEXT,
    "prevGenerationId" TEXT,
    "curGenerationId" TEXT,
    "scoreBefore" INTEGER,
    "potentielBefore" DECIMAL(18,4),
    "caYBefore" DECIMAL(18,4),
    "caYMinus1Before" DECIMAL(18,4),
    "scoreAfter" INTEGER,
    "potentielAfter" DECIMAL(18,4),
    "caYAfter" DECIMAL(18,4),
    "caYMinus1After" DECIMAL(18,4),
    "sfPayload" JSONB,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_sf_task_sync_run_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expo_sf_task_sync_run_startedAt_idx" ON "expo_sf_task_sync_run"("startedAt" DESC);

-- CreateIndex
CREATE INDEX "expo_sf_task_sync_run_recoJobId_idx" ON "expo_sf_task_sync_run"("recoJobId");

-- CreateIndex
CREATE INDEX "expo_sf_task_sync_run_item_runId_idx" ON "expo_sf_task_sync_run_item"("runId");

-- CreateIndex
CREATE INDEX "expo_sf_task_sync_run_item_exhibitorId_idx" ON "expo_sf_task_sync_run_item"("exhibitorId");

-- CreateIndex
CREATE INDEX "expo_sf_task_sync_run_item_companyName_idx" ON "expo_sf_task_sync_run_item"("companyName");

-- AddForeignKey
ALTER TABLE "expo_sf_task_sync_run_item" ADD CONSTRAINT "expo_sf_task_sync_run_item_runId_fkey" FOREIGN KEY ("runId") REFERENCES "expo_sf_task_sync_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;
