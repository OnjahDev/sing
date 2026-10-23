# Pipeline vas_recommender

Version productionnisée du code de recherche `datascience/` — mêmes étapes, mêmes sorties,
mais exécutée via le package `vas_recommender` avec credentials datalake depuis l'environnement.

## Lancer le pipeline

```bash
cd vas_recommender
poetry install
cp .env.example .env   # remplir DATALAKE_SQL_* (cf. back/.env)

# Pipeline complet
poetry run vas_recommender run

# Étapes individuelles
poetry run vas_recommender run --steps extract
poetry run vas_recommender run --steps recommendation
poetry run vas_recommender run --steps priorisation
poetry run vas_recommender run --steps recommendation,priorisation
```

Variables d'environnement (sinon flags CLI) :

| Variable | Défaut | Description |
|---|---|---|
| `VAS_RECOMMENDER_DATA_DIR` | `data` | Racine ; chaque run écrit dans `<data_dir>/recommender/<slug>/generated/<id>/{raw,interim,processed}` |
| `VAS_RECOMMENDER_INPUT_DIR` | `<data_dir>/input` | Racine input ; fichiers fixes sous `sessions/<slug>/recommender/` |
| `VAS_RECOMMENDER_CODEMARKETING_CSV` | `<input_dir>/prediction_codemarketing.csv` | Mapping code marketing (global, session-agnostique) |
| `VAS_RECOMMENDER_CATALOGUE_ENRICHISSEMENT_CSV` | `<input_dir>/sessions/<slug>/recommender/input_catalogue_vas.csv` (fallback legacy `…_silmo_26.csv`) | Enrichissement catalogue (stock, marge, …) |
| `VAS_RECOMMENDER_GROUPS_CONFIG` | `<input_dir>/sessions/<slug>/groups-config.json` | Config groupes : `nomGroupeMap`, `horsSalonSousSousFamilles`, `historyExcludePatterns`. Absent/clé absente → défauts (libellés = nomenclature VAS `code_marketing_labels.csv`, hors salon = `DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES`) |
| `VAS_RECOMMENDER_KEEP_GENERATIONS` | `3` | Rétention : nombre de générations conservées |
| `VAS_RECOMMENDER_SESSION` | `SILMO PARIS 2026` | Session cible |

## Pipeline de données

### 1. Extract (`extract.py`)

Corresponds à `datascience/src/dataset.py`. Lit le datalake et produit les fichiers `interim/`.

- **Import depuis l'Azure Datalake** — récupère les ventes, la prospection Salesforce et le référentiel produits VAS (`dwh.mvp_ai_vas_produit`). Les données brutes sont sauvegardées dans `data/raw/`.

- **Enrichissement du code marketing** (`data/interim/ventes_interim.csv`) — ajoute une colonne `code_marketing_enriched` qui combine le code marketing existant avec une prédiction ML pour les sessions antérieures à 2024, où la nomenclature n'était pas encore en place.

- **Catalogue VAS de la session** (`data/interim/catalogue_vas_26.csv`) — filtre les articles de la session cible ayant un code marketing renseigné, sauf les produits retirés dans Klipso (invisibles front + back, listés à part dans `data/interim/catalogue_produits_retires.csv`, voir [`knowledge/produits-klipso-retires.md`](../../knowledge/produits-klipso-retires.md)), puis enrichi depuis le fichier métier per-session `sessions/<slug>/recommender/input_catalogue_vas.csv` (configurable via `VAS_RECOMMENDER_CATALOGUE_ENRICHISSEMENT_CSV`).

  Source articles : vue `dwh.mvp_ai_vas_produit` (inclut libellés/descriptifs FR et EN Klipso). Colonnes descriptives exportées (renommées avant écriture CSV) :

  | Colonne CSV | Source lake | Description |
  |---|---|---|
  | `descriptif_fr` | `Descriptif` | Descriptif produit FR |
  | `descriptif_en` | `Descriptif_En` | Descriptif produit EN |
  | `libelle_en` | `Libelle_En` | Libellé Klipso EN (prioritaire pour `nameEn` côté app) |
  | `libelle_court_en` | `x_Libelle_court_en` | Libellé court EN (repli) |
  | `produit_id_kli` | `produit_id_kli` ou `tarif_id_kli` | Identifiant produit catalogue |

  L'enrichissement est un **left join sur `produit_code_kli`** : tous les produits du datalake sont conservés ; le fichier CSV (optionnel, par session) ajoute des colonnes et corrige le stock. Le CSV est **facultatif** : sans lui, le stock provient du datalake.

  | Colonne | Source | Description |
  |---|---|---|
  | `stock` | Datalake, **écrasé par produit** par le CSV s'il fournit une valeur | Stock total commercialisable. Base = `mvp_ai_vas_produit.stock` ; un produit présent dans le CSV (cellule non vide) prend la valeur CSV. `NaN` (ni datalake ni CSV) = illimité / sur-devis. Le `stock_disponible` datalake (vide) est ignoré. |
  | `tarif` | CSV | Tarif de référence métier |
  | `marge` | CSV | Marge unitaire |
  | `commentaire_stock` | CSV | Note libre sur le stock |
  | `objectif_ventes` | CSV | Objectif de ventes en quantité |
  | `vendu_a_date` | CSV | Ventes manuellement suivies à date |
  | `objectif_ca` | CSV | Objectif de CA |
  | `taux_effort_production` | CSV | Taux d'effort de production |
  | `quantite_vendu_silmo_26` | Datalake (calculé) | Somme des `Quantité commandée` dans `df_ventes` pour la session cible, par `produit_code_kli` (`Id klipso du produit`). `0` si aucune vente. |
  | `stock_disponible` | Calculé | `stock − quantite_vendu_silmo_26`. `NaN` si `stock` est `NaN` (produit illimité). |

  Un produit sans stock ni au datalake ni au CSV conserve `stock = NaN` et `stock_disponible = NaN` (traité comme disponible).

- **Exposants cible** (`data/interim/exposants_cible.csv`) — filtre les exposants SILMO PARIS 2026 avec l'état de prospection dans `STATUS_EXPOSANTS_CIBLES` (cf. `config.py` pour la liste à jour : `Inscrit enregistré` plus les statuts de prospection amont — pas encore inscrits), enrichi des indicateurs ventes 2026 : `ca_hors_vas`, `ca_vas`, `surface_stand_nu`, `surface_stand_nu_prec`, `annee_participation_prec`, `ca_demandee`/`surface_demandee` (CA et surface de stand demandés par l'exposant au niveau de l'opportunité Salesforce — colonnes `CA`/`Surface` de `df_prospection`, indépendantes de toute commande déjà enregistrée), plus `Identifiant dossier Calypso`, `Nb éditions` et `Fidélité` (statut de fidélité de l'édition courante repris des ventes `mvp_ai_vas_ventes`, jointure par `Compte` ; valeurs : `Ultra fidèle`, `Nouveau`, `Fidèle (Ancien Exposant)`, `Abandonniste`).

  `surface_stand_nu_prec` est la surface de la session la plus récente avant 2026, calculée sur les codes analytiques stand nu (`BOS01` — code courant, `BOS02` — code legacy des éditions antérieures) : si la `Quantité commandée > 1` elle est utilisée directement (stand nu réel) ; sinon la surface est extraite du nom du produit via regex (ex. `"12 m²"`, `"6m²"` pour les packs avec taille indiquée). Si aucune surface ne peut être déterminée (pack générique sans taille), `surface_stand_nu_prec` est `NA` et la composante historique est ignorée dans le calcul du potentiel VAS.

  **Limite connue** : `df_prospection` peut comporter plusieurs lignes (opportunités Salesforce) pour un même `Compte` sur une même session (cas rare) ; le filtre ne déduplique pas par compte.

- **Historique ventes des exposants cible** (`data/interim/historiques_ventes_exposants_cible.csv`) — extrait l'historique d'achats des exposants cible (produits avec `code_marketing_enriched` non vide).

### 2. Recommandations (`recommendation.py`)

Corresponds à `datascience/src/modeling/recommendation.py`. Produit `data/processed/recommendations.csv`.

Les produits avec `stock_disponible <= 0` sont exclus du catalogue avant tout calcul — ils ne peuvent apparaître dans aucune des trois logiques. Les produits avec `stock_disponible = NaN` (illimités / sur-devis) sont conservés.
Les recommandations sont calculées au niveau `code_marketing`. Le filtre stock s'applique **après** la jointure finale, au niveau des variantes Klipso (`produit_code_kli`) : les variantes avec `stock_disponible` non nul et ≤ 0 sont exclues du CSV de sortie. Si un `code_marketing` a plusieurs variantes (ex. kakémono 4 m et 8 m), une variante disponible suffit à conserver le code dans les recommandations. Les produits avec `stock_disponible = NaN` (illimités / sur-devis) sont conservés.

Pour chaque exposant cible, produit trois types de recommandations :

- **`achat_historique`** — produits achetés lors de sessions passées (hors SILMO 2026), limités aux produits présents dans le catalogue 2026
- **`top_best_seller`** — les 3 produits avec le score pondéré le plus élevé par famille produit (`sous_famille` du catalogue), pour chacun des objectifs `Business`, `Visibilité`, `Expérience`, soit 9 best sellers au total. Le score pondéré applique la même décroissance temporelle que `achat_historique` : `Quantité commandée × exp(−ln(2) / HALF_LIFE × recence)`. Ajoutés pour chaque exposant absent de son historique, dédoublonnés entre familles. Objectifs configurables via `OBJECTIFS_PARTICIPATION` dans `recommendation.py`
- **`hors_salon`** — tous les produits de communication utilisables en dehors du salon (campagnes digitales, catalogue digital) présents dans le catalogue 2026, ajoutés pour chaque exposant absent des deux logiques précédentes. Les `code_marketing` sont **dérivés automatiquement** du catalogue : tout produit dont la `sous_sous_famille` figure dans la clé `horsSalonSousSousFamilles` de `groups-config.json` (défaut : Campagnes Digitales de Contenu / Catalogue digital / Campagnes digitales de Display). Matching insensible à la casse ; `[]` désactive la logique. Cf. `VAS_RECOMMENDER_GROUPS_CONFIG` ci-dessus

  **Multi-salon** : la config est lue **par session** (`sessions/<slug>/groups-config.json`) et les codes sont dérivés du catalogue **de cette session**. Chaque salon récupère donc bien les produits de ses sous-sous-familles configurées. ⚠️ Le matching porte sur le **libellé exact** de `sous_sous_famille` (à la casse/espaces près) : les 3 valeurs par défaut sont la taxonomie SILMO. Un salon dont le catalogue emploie d'autres libellés doit renseigner `horsSalonSousSousFamilles` avec **ses** valeurs, sinon aucun produit n'est dérivé. À chaque run, le log `hors_salon : N code(s) dérivé(s) de M sous-sous-famille(s)` permet de repérer un `N = 0` symptomatique d'un libellé non concordant.

L'agrégation se fait par `(Compte, code marketing)` — une ligne par famille produit. Une jointure finale avec `catalogue_vas_26.csv` associe aux codes marketing les articles Klipso correspondants.

Colonnes du résultat :

- `Logique` — source de la recommandation (`achat_historique`, `top_best_seller` ou `hors_salon`)
- `achat_26` — `1` si le produit a déjà été acheté sur SILMO 2026, `0` sinon
- `recence` — nombre d'années depuis le dernier achat (`NA` pour best sellers et hors_salon)
- `frequence` — somme des quantités commandées historiquement (`0` pour best sellers et hors_salon)
- `qty_globale` — somme des quantités pondérées par la décroissance temporelle (`HALF_LIFE`) pour cette famille produit (uniquement pour `top_best_seller`)
- `score` — score de recommandation pour trier les suggestions par pertinence :
  - `achat_historique` : `frequence × exp(−ln(2) / HALF_LIFE × recence)` — toujours positif ; paramètre `HALF_LIFE` (défaut : 2 ans)
  - `top_best_seller` : `qty_globale / max_qty_globale − 1` — dans `(−1, 0)`, en dessous des `achat_historique`
  - `hors_salon` : `−1`, en dessous des `top_best_seller`
- `article_nom_kli` — nom de l'article dans Klipso
- `produit_code_kli` — code produit Klipso
- `article_nom` — libellé article catalogue 2026
- `sous_famille` — famille produit (ex. Visibilité, Business)
- `sous_sous_famille` — sous-catégorie produit (ex. Campagnes digitales de Display)
- `tarif_base_produit` — prix de base du tarif Klipso ; utilisé comme critère de tri secondaire (prix croissant à score égal, pour ordonner les variantes d'un même produit du moins cher au plus cher)
- `nom_groupe` : nom de la carte catalogue, commun à toutes les variantes d'un même `code_marketing` : libellé `nomGroupeMap` de `groups-config.json` s'il existe (ex. `"Kakémono au dessus du stand"`), sinon libellé de la nomenclature VAS (`<input_dir>/code_marketing_labels.csv`, ex. `"Exposition matériel"`), sinon le code marketing. Jamais le nom d'un format (cf. `knowledge/catalogue-cartes-produits.md`)
- `vas_hors_salon` — `1` si le produit est utilisable hors salon (avant/après), `0` si exclusivement sur salon

### 3. Priorisation des comptes (`priorisation.py`)

Corresponds à `datascience/src/modeling/priorisation.py`. Produit `data/processed/priorisation.csv` et `priorisation_metrics.csv`.

Construit le score de priorisation à partir des indicateurs présents dans `exposants_cible.csv` (calculés par `extract.py`) et de `ventes_interim.csv`.

**Médiane de référence** — calculée sur toutes les sessions Paris hors SILMO 2026, uniquement pour les paires (Compte × Session) où du VAS a été acheté et `ca_hors_vas > 0` :

```
mediane_ratio_vas = médiane(CA VAS / CA hors VAS)
```

**Potentiel VAS** — défini comme le maximum de trois composantes :

| Composante | Formule | Interprétation |
|---|---|---|
| Médiane | `ca_hors_vas_effectif × mediane_ratio_vas` | VAS attendu si l'exposant atteint le ratio historique médian |
| Historique ajusté | `min(ca_vas_prec × surface_ratio, ca_hors_vas_effectif × 20%)` | VAS précédent projeté sur la surface actuelle, plafonné à 20% du CA hors VAS |
| Actuel | `ca_vas` | VAS déjà acheté sur SILMO 2026 (jamais de repli : pas de "VAS demandé" côté Salesforce) |

`ca_hors_vas_effectif`/`surface_stand_nu_effectif` reprennent `ca_hors_vas`/`surface_stand_nu` (commande déjà enregistrée pour la session en cours) et retombent sur `ca_demandee`/`surface_demandee` (CA/surface de stand demandés côté opportunité Salesforce) quand aucune commande n'existe encore — utile pour les comptes pas encore inscrits (`Option`, `Intérêt`…), dont les indicateurs réels sont à `0`.

`surface_ratio = clip(surface_stand_nu_effectif / surface_stand_nu_prec, 1, 10)`. Deux garde-fous évitent qu'un historique connu soit écrasé à `0` faute d'info sur l'année en cours :
- si `ca_hors_vas_effectif` (réel et demandé) est totalement inconnu, le plafond `× 20%` n'est pas appliqué (pas de plafond à `0`) plutôt que d'annuler la composante historique ;
- si `surface_stand_nu_effectif` (réel et demandé) est totalement inconnu mais que `surface_stand_nu_prec` existe, `surface_ratio` est fixé à `1` (hypothèse "même surface que la dernière fois") plutôt que d'exclure la composante.

Seul un compte sans commande réelle, sans CA/surface demandé et sans historique VAS d'une édition précédente reste à `potentiel_vas = 0`.

**Increment VAS** — `potentiel_vas − ca_vas` : marge de progression estimée.

**Segmentation VAS** — chaque exposant est classé dans un segment selon son historique d'achat VAS :

- `acheteur_vas` — a acheté du VAS lors d'une session précédente **ou** sur SILMO 2026
- `non_acheteur_vas` — aucun achat VAS ni en 2026 ni lors des sessions précédentes

**Métriques portefeuille** — calculées par segment avec une probabilité de conversion appliquée au potentiel brut :

| Constante | Valeur | Segment |
|---|---|---|
| `PROBA_ACHETEUR_VAS` | 0.65 | `acheteur_vas` |
| `PROBA_NON_ACHETEUR_VAS` | 0.10 | `non_acheteur_vas` |

`total_estimated_ca_vas = potentiel_vas × proba_segment`

La ligne `total` agrège les deux segments. L'objectif de CA n'est **pas** émis par le moteur : il est porté par le back (`SessionCommercialObjective.revenueTargetHt`, par session, éditable au front).

Résultats sauvegardés dans :

- `data/processed/priorisation.csv` — un compte par ligne, trié par `potentiel_vas` décroissant. Colonnes : `Compte`, `segment_vas`, `ca_hors_vas`, `ca_vas`, `surface_stand_nu`, `surface_stand_nu_prec`, `ca_hors_vas_prec`, `ca_vas_prec`, `annee_participation_prec`, `ca_demandee`, `surface_demandee`, `potentiel_vas`, `increment_vas`
- `data/processed/priorisation_metrics.csv` — agrégats par segment. Colonnes : `segment_vas`, `nb_comptes`, `potentiel_vas_brut`, `total_estimated_ca_vas`
