-- GUID produit Klipso (`produit_id_kli`) distinct du PK `id`.
-- Les produits neufs ont `id = ${sessionId}:${produit_id_kli}` ; les produits
-- SILMO legacy ont encore le GUID brut comme `id`. Gaia attend le GUID seul
-- dans `IdProduit` — on le stocke donc dans une colonne dédiée (même pattern
-- que `klipso_societe_id` / `klipso_individu_id` sur expo_exhibitor).
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) pour exclure le
-- drift hérité connu (index GIN tsvector, DROP DEFAULT, renommages cosmétiques).

ALTER TABLE "expo_product" ADD COLUMN "klipso_produit_id" TEXT;

-- Backfill : suffixe après `session_id:` si l'id est scopé, sinon l'id lui-même
-- (lignes historiques dont le PK est déjà le GUID Klipso).
UPDATE "expo_product"
SET "klipso_produit_id" = CASE
  WHEN "id" LIKE "session_id" || ':%'
    THEN substring("id" FROM length("session_id") + 2)
  ELSE "id"
END
WHERE "klipso_produit_id" IS NULL;

CREATE INDEX "expo_product_session_id_klipso_produit_id_idx"
  ON "expo_product"("session_id", "klipso_produit_id");
