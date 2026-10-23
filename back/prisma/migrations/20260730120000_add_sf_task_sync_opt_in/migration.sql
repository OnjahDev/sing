-- Opt-in explicite à la synchronisation des tâches Salesforce, par salon.
--
-- Contexte : le 28/07/2026 un clic « Ajouter » sur GOURMET SELECTION 2027 dans
-- /manage-sessions a créé 6285 tâches réelles dans le Salesforce de production. Le clic
-- déclenchait un RecoJob, dont l'import appelle en fin de course la synchro des tâches ;
-- rien ne demandait confirmation et rien ne signalait le volume. Désactiver le salon
-- ensuite n'a supprimé aucune tâche.
--
-- `sf_task_sync_enabled` est une PURE PERMISSION lue par la synchro : la basculer ne crée
-- et ne supprime rien, elle autorise seulement le PROCHAIN recalcul à pousser. Défaut
-- `false`, donc ajouter ou réactiver un salon est désormais sans effet côté Salesforce.
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) pour exclure le drift hérité
-- connu (index GIN tsvector search_document, DROP DEFAULT, renommages cosmétiques) — voir
-- convention équipe DB.

-- AlterTable
ALTER TABLE "expo_session" ADD COLUMN "sf_task_sync_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "expo_session" ADD COLUMN "sf_task_sync_enabled_at" TIMESTAMP(3);
ALTER TABLE "expo_session" ADD COLUMN "sf_task_sync_enabled_by" TEXT;

-- Backfill : seuls les salons qui poussent DÉJÀ des tâches conservent l'autorisation
-- (SILMO 2026, RETROMOBILE 2027…), pour ne pas interrompre un flux en production. Un salon
-- sans aucune tâche n'a rien à préserver : le laisser à `false` est strictement plus sûr et
-- correspond au nouveau comportement voulu (opt-in délibéré).
UPDATE "expo_session" s
SET "sf_task_sync_enabled" = true,
    "sf_task_sync_enabled_at" = NOW()
WHERE EXISTS (
  SELECT 1
  FROM "expo_tache_sf" t
  JOIN "expo_exhibitor" e ON e."id" = t."exhibitorId"
  WHERE e."session_id" = s."id"
);

-- AlterTable : le journal des synchros porte désormais aussi les suppressions manuelles,
-- écrites au démarrage (et non a posteriori) pour exposer leur progression au front.
-- Les lignes existantes sont toutes des synchros terminées → SYNC / DONE.
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "operation" TEXT NOT NULL DEFAULT 'SYNC';
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'DONE';
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "deleted" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "processed" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "total" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "error" TEXT;
ALTER TABLE "expo_sf_task_sync_run" ADD COLUMN "triggered_by_email" TEXT;

-- CreateIndex : lecture du run de suppression en cours pour un salon (poll du front).
CREATE INDEX "expo_sf_task_sync_run_status_idx" ON "expo_sf_task_sync_run"("status");
