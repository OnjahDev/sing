-- Ajoute la colonne `name` (nullable) au plan d'action commercial pour permettre l'édition manuelle du libellé.
ALTER TABLE "expo_commercial_action_plan"
  ADD COLUMN "name" TEXT;
