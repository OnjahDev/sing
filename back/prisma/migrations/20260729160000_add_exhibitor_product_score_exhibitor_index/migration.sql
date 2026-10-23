-- CreateIndex
-- `IF NOT EXISTS` : l'index a été créé à la main sur la production le 29/07/2026
-- (via CREATE INDEX CONCURRENTLY) pour débloquer la suppression d'une session.
-- La migration doit donc être un no-op en production et créer réellement l'index
-- sur les autres environnements.
CREATE INDEX IF NOT EXISTS "expo_exhibitor_product_score_exhibitorId_idx" ON "expo_exhibitor_product_score"("exhibitorId");
