-- AlterTable
ALTER TABLE "expo_exhibitor_prio" ADD COLUMN     "segment_vas" TEXT;

-- NOTE : le `migrate dev` régénère un drift connu (DROP INDEX "expo_exhibitor_search_document_idx"
-- + surface_delta DROP DEFAULT) car l'index GIN tsvector est géré hors schéma (migration
-- 20260522120000_exhibitor_search_document_gin) et `searchDocument` est Unsupported("tsvector").
-- Ces lignes parasites ont été retirées (cf. convention : les migrations 20260525/20260526 ne les
-- contiennent pas non plus). Ne garder que l'ajout de colonne ci-dessus.
