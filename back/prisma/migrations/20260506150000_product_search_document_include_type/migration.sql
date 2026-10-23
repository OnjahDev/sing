-- Inclut le type produit dans le tsvector (recherche ex. STAND, MEDIA).
-- On n'utilise pas "type"::text : le cast enum → text n'est pas IMMUTABLE, interdit pour une colonne générée (42P17).
DROP INDEX IF EXISTS "expo_product_search_document_idx";
ALTER TABLE "expo_product" DROP COLUMN "search_document";

ALTER TABLE "expo_product" ADD COLUMN "search_document" tsvector
GENERATED ALWAYS AS (
  to_tsvector(
    'simple',
    coalesce("nameFr", '') || ' ' ||
    coalesce("nameEn", '') || ' ' ||
    coalesce("descriptionFr", '') || ' ' ||
    coalesce("descriptionEn", '') || ' ' ||
    (
      CASE "type"
        WHEN 'STAND'::"ProductType" THEN 'STAND'
        WHEN 'SPONSORSHIP'::"ProductType" THEN 'SPONSORSHIP'
        WHEN 'SERVICE'::"ProductType" THEN 'SERVICE'
        WHEN 'MEDIA'::"ProductType" THEN 'MEDIA'
        WHEN 'OTHER'::"ProductType" THEN 'OTHER'
        ELSE ''
      END
    )
  )
) STORED;

CREATE INDEX "expo_product_search_document_idx" ON "expo_product" USING GIN ("search_document");
