-- Bloc F multi-salon : 3 colonnes nullables sur expo_session.
-- SQL isolé via `prisma migrate diff` (schéma avant/après) puis curaté pour
-- exclure le drift hérité connu (index GIN tsvector search_document, DROP DEFAULT
-- implantationSectors/surface_delta, renommages d'index budget_tier) — sans impact
-- fonctionnel, à ne jamais embarquer en deploy. Voir convention équipe DB.

-- AlterTable
ALTER TABLE "expo_session" ADD COLUMN     "calypso_dossier_base_url" TEXT,
ADD COLUMN     "news_model_tier" TEXT,
ADD COLUMN     "salon_website_url" TEXT;
