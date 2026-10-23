-- Dernières valeurs VAS écrites sur la tâche Salesforce (détection de changement cycle de vie).
ALTER TABLE "expo_tache_sf" ADD COLUMN "lastVasScore" INTEGER;
ALTER TABLE "expo_tache_sf" ADD COLUMN "lastVasPotentiel" DECIMAL(18, 4);
ALTER TABLE "expo_tache_sf" ADD COLUMN "lastVasCaY" DECIMAL(18, 4);
ALTER TABLE "expo_tache_sf" ADD COLUMN "lastVasCaYMinus1" DECIMAL(18, 4);
