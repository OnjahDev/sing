-- NOTE : drift connu retiré (DROP INDEX "expo_exhibitor_search_document_idx" + surface_delta
-- DROP DEFAULT) que `migrate dev` régénère en parasite — l'index GIN tsvector est géré hors
-- schéma (migration 20260522120000_exhibitor_search_document_gin). On ne garde que l'ajout stock.

-- AlterTable
ALTER TABLE "expo_product" ADD COLUMN     "stock" INTEGER,
ADD COLUMN     "stockDisponible" INTEGER;
