-- Brief 2 — découverte automatique des sources fiables du secteur (lazy, au 1er Brief 2).
-- Horodatage de la dernière tentative de découverte : non nul = déjà tenté (même si rien
-- trouvé) → pas de re-recherche automatique, y compris après un redémarrage. Nettoyer la
-- colonne (ou bouton « relancer la découverte ») pour forcer un nouveau passage.
-- Colonne nullable, additive : aucun backfill, aucun risque sur l'existant.

-- AlterTable
ALTER TABLE "expo_session" ADD COLUMN     "sector_sources_discovered_at" TIMESTAMP(3);
