-- Identité exposant scopée session (cf. modèle Product : id global + unicité métier
-- portée par une clé composite). Le PK global `id` (= `ID SF compte`) empêchait un même
-- compte SF d'exister sur deux éditions : l'upsert `where {id}` retombait sur `update`
-- sans réécrire `session_id`, laissant le compte accroché à l'ancienne édition.
--
-- On introduit `sf_account_id` (clé naturelle par session) et l'unique `(session_id,
-- sf_account_id)`. Backfill `sf_account_id = id` : les ids existants SONT déjà la clé
-- naturelle, donc le composite est trivialement unique (id global = unique).
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) pour exclure le drift hérité
-- connu (index GIN tsvector search_document, DROP DEFAULT, renommages cosmétiques) — voir
-- convention équipe DB.

-- AlterTable : colonne nullable d'abord pour permettre le backfill.
ALTER TABLE "expo_exhibitor" ADD COLUMN "sf_account_id" TEXT;

-- Backfill : la clé naturelle est l'id actuel (ID SF compte brut ou GUID Klipso legacy).
UPDATE "expo_exhibitor" SET "sf_account_id" = "id" WHERE "sf_account_id" IS NULL;

-- Verrouille la colonne désormais peuplée.
ALTER TABLE "expo_exhibitor" ALTER COLUMN "sf_account_id" SET NOT NULL;

-- CreateIndex : unicité métier scopée session (autorise le même compte sur N éditions).
CREATE UNIQUE INDEX "expo_exhibitor_session_id_sf_account_id_key" ON "expo_exhibitor"("session_id", "sf_account_id");
