-- AlterTable
ALTER TABLE "expo_exhibitor_product_score" ADD COLUMN "productCode" TEXT;

-- Backfill from catalogue product code
UPDATE "expo_exhibitor_product_score" s
SET "productCode" = p.code
FROM "expo_product" p
WHERE s."productId" = p.id;

-- AlterTable
ALTER TABLE "expo_exhibitor_product_score" ALTER COLUMN "productCode" SET NOT NULL;
