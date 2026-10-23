-- Statut VAS observé (Statut_VAS__c) avant/après ce run, pour tracer l'évolution
-- du statut commercial (Non contacté / Contacté / Refusé…) sans accès Salesforce.
ALTER TABLE "expo_sf_task_sync_run_item" ADD COLUMN "statutBefore" TEXT;
ALTER TABLE "expo_sf_task_sync_run_item" ADD COLUMN "statutAfter" TEXT;
