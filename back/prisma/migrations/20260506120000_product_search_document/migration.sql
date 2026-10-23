-- Full-text search vector on expo_product (not mapped in Prisma schema; used via $queryRaw)

ALTER TABLE "expo_product" ADD COLUMN "search_document" tsvector
GENERATED ALWAYS AS (
  to_tsvector(
    'simple',
    coalesce("nameFr", '') || ' ' ||
    coalesce("nameEn", '') || ' ' ||
    coalesce("descriptionFr", '') || ' ' ||
    coalesce("descriptionEn", '')
  )
) STORED;

CREATE INDEX "expo_product_search_document_idx" ON "expo_product" USING GIN ("search_document");
