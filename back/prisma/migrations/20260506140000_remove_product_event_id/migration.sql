-- Produits sans rattachement salon : suppression de eventId sur expo_product

ALTER TABLE "expo_product" DROP CONSTRAINT IF EXISTS "expo_product_eventId_fkey";

DROP INDEX IF EXISTS "expo_product_eventId_code_key";

DROP INDEX IF EXISTS "expo_product_eventId_idx";

ALTER TABLE "expo_product" DROP COLUMN IF EXISTS "eventId";

CREATE UNIQUE INDEX "expo_product_code_key" ON "expo_product"("code");
