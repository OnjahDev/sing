-- Migration multi-salon : colonnes A/B/E manquantes en base. Elles existaient déjà dans
-- `schema.prisma` + le client Prisma généré (donc SELECT au runtime), mais aucune migration ne
-- les créait — seul le Bloc F avait la sienne. D'où l'erreur P2022 `column ... does not exist`.
--   Bloc B : expo_session.sector + vas_families (injectés dans les prompts {salon.*}).
--   Bloc A : 7 colonnes news_* (recherche d'actus Brief 2 configurable par salon).
--   Bloc E : expo_llm_attachment.session_id (scoping par salon → corrige la fuite inter-salon).
--
-- SQL isolé via `prisma migrate diff --from-config-datasource --to-schema`, curaté pour exclure le
-- drift hérité connu et intentionnel (DROP INDEX GIN tsvector expo_exhibitor_search_document_idx ;
-- DROP DEFAULT implantationSectors / surface_delta ; RENAME INDEX budget_tier) — sans impact
-- fonctionnel, à NE JAMAIS embarquer en deploy (casserait la recherche plein-texte). Convention
-- équipe DB (G. Duhamel) ; réconciliation = dette #24. Appliquer via `prisma migrate deploy`.

-- AlterTable — Bloc A (news_*) + Bloc B (sector, vas_families)
ALTER TABLE "expo_session" ADD COLUMN     "news_max_age_days" INTEGER NOT NULL DEFAULT 365,
ADD COLUMN     "news_max_articles" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "news_min_confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
ADD COLUMN     "news_name_stopwords" TEXT[],
ADD COLUMN     "news_search_domains" TEXT[],
ADD COLUMN     "news_search_keywords" TEXT[],
ADD COLUMN     "news_signal_categories" TEXT[],
ADD COLUMN     "sector" TEXT,
ADD COLUMN     "vas_families" TEXT[];

-- AlterTable — Bloc E : session_id NOT NULL sur une table existante.
-- ADD nullable -> backfill mono-salon (données legacy SILMO) -> SET NOT NULL, pour rester sûr en
-- staging/prod si la table contient des lignes. Sur une table vide (base dev) l'UPDATE est un no-op.
ALTER TABLE "expo_llm_attachment" ADD COLUMN "session_id" TEXT;
UPDATE "expo_llm_attachment" SET "session_id" = 'silmo-paris-2026' WHERE "session_id" IS NULL;
ALTER TABLE "expo_llm_attachment" ALTER COLUMN "session_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "expo_llm_attachment_session_id_idx" ON "expo_llm_attachment"("session_id");

-- AddForeignKey
ALTER TABLE "expo_llm_attachment" ADD CONSTRAINT "expo_llm_attachment_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
