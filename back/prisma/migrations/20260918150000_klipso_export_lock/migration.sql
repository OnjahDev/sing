-- Verrou d'exclusion mutuelle des exports Klipso, à la maille du salon.
--
-- Une ligne n'existe que pendant un export. Elle sérialise les écritures vers Gaia et
-- referme deux fenêtres « je lis, je décide, j'écris » que le code ne pouvait pas
-- fermer seul :
--   1. le dédoublonnage par `content_hash` — deux clics simultanés lisent tous les deux
--      « aucun devis pour ce panier » et créent deux devis chez Klipso ;
--   2. le décompte des devis déjà engagés — deux commerciaux qui poussent le même
--      produit rare au même instant lisent tous les deux un stock encore libre.
--
-- La maille est le salon parce que le décompte des devis engagés balaie tout le salon :
-- un verrou par lignée commercial × exposant traiterait le doublon sans rien garantir
-- sur le stock.
--
-- `expires_at` ne borne pas un export lent, elle rattrape un processus mort en plein
-- vol : sans elle, un redémarrage au mauvais moment bloquerait définitivement tout
-- export du salon.
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) pour exclure le drift
-- hérité connu (index GIN tsvector, DROP DEFAULT, renommages cosmétiques).

CREATE TABLE "expo_klipso_export_lock" (
    "session_id" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "holder" TEXT,
    "acquired_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_klipso_export_lock_pkey" PRIMARY KEY ("session_id")
);

ALTER TABLE "expo_klipso_export_lock"
    ADD CONSTRAINT "expo_klipso_export_lock_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "expo_session"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
