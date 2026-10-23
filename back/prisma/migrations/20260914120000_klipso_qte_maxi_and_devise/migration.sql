-- Garde-fous quantité Klipso + devise de facturation dynamique.
--
-- `expo_product.qte_maxi` : borne haute par ligne de panier (`klipso.produit.QteMaxi`,
-- arrondie à l'entier inférieur). Renseignée sur ~21 000 des 259 000 produits du
-- datalake : la contrainte n'existe que pour certains produits, NULL = pas de limite.
-- Colonne NEUVE, volontairement distincte de `stock_disponible` — cette dernière
-- alimente déjà les recommandations, le catalogue V2 et les prompts, et n'est pas
-- touchée ici.
--
-- `expo_session.klipso_devise` : `klipso.evenement.DevisesFact`, résolue par le même
-- enrichissement datalake que `klipso_instance` / `gaia_event_id`. NULL → repli EUR
-- (comportement Gaia confirmé par LENI, ticket Calypso Assistance #50738).
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) pour exclure le drift
-- hérité connu (index GIN tsvector, DROP DEFAULT, renommages cosmétiques).

ALTER TABLE "expo_product" ADD COLUMN "qte_maxi" INTEGER;

ALTER TABLE "expo_session" ADD COLUMN "klipso_devise" TEXT;
