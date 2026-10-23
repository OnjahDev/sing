-- Compteurs métier dénormalisés sur le job (affichage admin, backfill depuis la génération liée).
ALTER TABLE "expo_reco_job" ADD COLUMN "exhibitorCount" INTEGER;
ALTER TABLE "expo_reco_job" ADD COLUMN "recommendationCount" INTEGER;

UPDATE "expo_reco_job" j
SET
  "exhibitorCount" = g."exhibitorCount",
  "recommendationCount" = g."recommendationCount"
FROM "expo_product_score_generation" g
WHERE j."productScoreGenerationId" = g.id;
