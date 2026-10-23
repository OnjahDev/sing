-- NOTE : drift connu retiré (DROP INDEX "expo_exhibitor_search_document_idx" + surface_delta
-- DROP DEFAULT) que `migrate dev` régénère en parasite — l'index GIN tsvector est géré hors
-- schéma (migration 20260522120000_exhibitor_search_document_gin). On ne garde que le CREATE TABLE.

-- CreateTable
CREATE TABLE "expo_reco_job" (
    "id" TEXT NOT NULL,
    "engineJobId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "triggeredBy" TEXT NOT NULL,
    "triggeredByUserId" TEXT,
    "phase" TEXT,
    "percent" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,
    "error" TEXT,
    "recommendationsPath" TEXT,
    "priorisationPath" TEXT,
    "productScoreGenerationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "importedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_reco_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expo_reco_job_status_idx" ON "expo_reco_job"("status");

-- CreateIndex
CREATE INDEX "expo_reco_job_createdAt_idx" ON "expo_reco_job"("createdAt" DESC);

-- AddForeignKey
ALTER TABLE "expo_reco_job" ADD CONSTRAINT "expo_reco_job_productScoreGenerationId_fkey" FOREIGN KEY ("productScoreGenerationId") REFERENCES "expo_product_score_generation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
