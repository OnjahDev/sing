-- Générations créées avant dataLakeSession / exhibitorCount : valeurs sûres en base
UPDATE "expo_product_score_generation"
SET "dataLakeSession" = COALESCE("dataLakeSession", '')
WHERE "dataLakeSession" IS NULL;

UPDATE "expo_product_score_generation"
SET "exhibitorCount" = COALESCE("exhibitorCount", 0)
WHERE "exhibitorCount" IS NULL;

UPDATE "expo_product_score_generation" AS g
SET "exhibitorCount" = sub.cnt
FROM (
  SELECT
    "productScoreGenerationId",
    COUNT(DISTINCT "exhibitorId")::INTEGER AS cnt
  FROM "expo_exhibitor_product_score"
  GROUP BY "productScoreGenerationId"
) AS sub
WHERE g.id = sub."productScoreGenerationId"
  AND g."exhibitorCount" = 0;
