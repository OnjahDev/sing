# Produits retirés dans Klipso (invisibles front + back)

Quels produits Klipso la plateforme écarte du catalogue proposé aux commerciaux, et
lesquels elle garde. Issues GitHub #46 (catalogue) et #50 (paniers et briefs).

> À jour au 2026-10-16 (base `2a53dc8`).

## La règle

Dans Klipso, un produit porte deux cases dans `klipso.produit` (type `bit`, nullable) :
`x_Invisible_Front` et `x_Invisible_Back`. Elles ne sont pas dans
`dwh.mvp_ai_vas_produit` : on les lit par jointure
`klipso.produit.Id = mvp_ai_vas_produit.produit_id_kli`.

| `x_Invisible_Front` | `x_Invisible_Back` | Statut | Dans la plateforme |
|---|---|---|---|
| 1 | 1 | **retiré de la vente** | écarté du catalogue, des recommandations et des scores |
| 1 | 0 ou NULL | masqué côté exposant, toujours vendu | gardé |
| 0 ou NULL | 1 | prestations de stand, du bruit | gardé |
| 0 ou NULL | 0 ou NULL | visible | gardé |

Le flag décrit l'état **actuel** du produit pour la session en cours (exemple métier :
un kakemono paramétré en mai, retiré de la vente en septembre). Un NULL ou une
jointure ratée vaut « visible » : on ne masque jamais un produit sur une supposition.

## Ce qui n'est pas filtré

- **L'historique des ventes.** Une vente passée reste comptée, même si le produit a
  été retiré depuis (validé par le métier le 2026-10-15). Le référentiel produit
  garde donc les produits retirés pour classer les ventes VAS / hors VAS
  (`enrich_code_marketing` dans `vas_recommender/vas_recommender/extract.py`, et la
  CTE de `back/src/graphql-api/marketing-code-prediction.sql.ts`).
- **Un brief déjà envoyé à Klipso.** Son devis existe : le brief garde ses lignes,
  c'est la trace de ce qui est parti. Il n'est de toute façon jamais renvoyé.
- **Un produit masqué par un admin.** Il suit toujours la règle de #46 : déjà au
  panier, il y reste à sa quantité enregistrée ou moins, sans pouvoir être ajouté
  ailleurs ni augmenté (`RecommendationCartService.setItems`).

## Paniers et briefs (#50)

Règle validée par Emma le 2026-10-16 sur #50. Elle remplace, pour les produits
retirés de Klipso, la règle de #46 « un produit déjà dans un panier y reste ».

À chaque import du catalogue (import reco du matin, ou `data:import`), juste après le
masquage, `removeRetiredProductsFromCarts`
(`back/src/data-import/retired-products-cart-cleanup.ts`) retire :

- des **paniers** de la session, les lignes de ces produits ;
- des **briefs pas encore envoyés à Klipso** (aucun devis réel), les mêmes lignes,
  car un brief s'exporte aussi vers Klipso (`exportPlan`).

Produits visés : ceux de la session listés dans `catalogue_produits_retires.csv` **et**
masqués (`isActive = false`). Un produit masqué par un admin, ou inactif sans être
listé ce matin-là, n'est pas touché. Seul l'import pose `isActive = false` sur un
produit (vérifié le 2026-10-16).

Le commercial voit ce qui a été retiré, et pourquoi : la liste est gardée sur son
panier (`RecommendationCart.withdrawnProductsNotice`, JSON) et affichée en bandeau sur
la fiche exposant, par exemple « Kakemono retiré du panier : produit retiré de la vente
dans Klipso ». Elle reste affichée jusqu'à ce qu'il clique « J'ai compris »
(mutation `dismissRecommendationCartWithdrawnProducts`). Le bandeau est hors du
panneau panier, qui disparaît quand le panier est vide.

Devis déjà envoyé : le panier nettoyé a une autre empreinte (`contentHash`) que le
devis, il repasse donc « modifié depuis l'envoi ». En mode « mettre à jour », le
réexport supprime la ligne dans le devis Klipso.

## Où la règle est appliquée

```mermaid
flowchart LR
  L["klipso.produit (flags)"] --> Q["datalake.py QUERY_ARTICLES (colonne klipso_retire)"]
  Q --> S["extract.py split_catalogue_edition"]
  S --> C["catalogue_vas_26.csv (sans les retirés)"]
  S --> R["catalogue_produits_retires.csv"]
  C --> I["import catalogue : isActive = true"]
  R --> D["import catalogue : isActive = false"]
  L --> G["catalogue-groups-by-session.query.ts (groupes)"]
```

1. **Moteur reco** : `QUERY_ARTICLES` et son repli `QUERY_ARTICLES_BY_ANALYTIQUE`
   (`vas_recommender/vas_recommender/datalake.py`) ajoutent la colonne
   `klipso_retire` (1 = front et back) sans filtrer les lignes.
   `split_catalogue_edition` (`extract.py`) retire ces produits du catalogue de
   l'édition cible. Les recommandations et les scores partent de ce catalogue : les
   produits retirés n'y entrent plus.
2. **Liste des retirés** : `extract.py` écrit à chaque génération
   `data/interim/catalogue_produits_retires.csv` (`produit_code_kli`,
   `produit_id_kli`) : les produits de l'édition cible flaggés front et back.
3. **Import back** : `importGeneratedCatalogFromCsv`
   (`back/src/data-import/generated-catalog-import.ts`) lit ce fichier à côté du
   catalogue et passe `Product.isActive` à `false` pour ces codes
   (`deactivateRetiredProducts`). Le produit n'est **jamais supprimé** (paniers et
   devis peuvent pointer dessus). Un produit à nouveau listé par le moteur repasse à
   `isActive = true`. Sans fichier (moteur plus ancien), rien n'est masqué.
4. **Affichage** : le catalogue, les produits scorés et les ajouts au panier ne
   montrent que les produits `isActive = true` (filtre déjà en place dans
   `product-catalog.service.ts`, `exhibitor-scored-product.service.ts`,
   `vas-catalog-tree.service.ts`).
5. **Groupes de produits** : `CATALOGUE_GROUPS_BY_SESSION_SQL`
   (`back/src/datalake-sql/catalogue-groups-by-session.query.ts`) exclut aussi les
   retirés, pour qu'un groupe ne naisse pas d'un produit qui n'est plus vendu.

## Ordres de grandeur (lake, 2026-10-15)

| Édition | Produits | dont front + back | Avec code marketing | dont front + back | Front seul (code marketing) |
|---|---|---|---|---|---|
| GOURMET SELECTION 2026 | 1 161 | 361 | 39 | 2 | 10 |
| INTERMAT 2027 | 1 736 | 419 | 108 | 31 | 7 |
