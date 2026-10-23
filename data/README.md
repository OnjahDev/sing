# data/

Données d'entrée, ressources et sorties de pipeline de la plateforme. Une partie
est **versionnée** (entrées fixes, images, cache groupes), une partie est
**locale / générée** (gitignored).

## Arborescence

| Dossier / fichier | Versionné ? | Contenu |
|-------------------|:-----------:|---------|
| `input/sessions/<slug>/` | oui | Données **spécifiques session** : `taxonomy.json`, `groups-config.json`, `groups/*.json`, `recommender/*.csv` |
| `input/prompts/*.md` | oui | Snapshot des prompts LLM (dernières versions Silmo) servant à **initialiser les prompts par défaut** de toute nouvelle session |
| `input/code_marketing_labels.csv` | oui | Nom des cartes catalogue par code marketing, dérivé de la nomenclature VAS (back + vas_recommender), voir [`knowledge/catalogue-cartes-produits.md`](../knowledge/catalogue-cartes-produits.md) |
| `input/prediction_codemarketing.csv` | oui | Mapping nom produit → code marketing (global, tous salons), lu par le moteur et par `data:import --code-marketing-predictions`. |
| `input/images/` | oui | Images produits + `image_map.csv` (table produit_code_kli → fichier image) |
| `seed.json` | oui | Jeu de données de seed (dev) |
| `recommender/<slug>/generated/<id>/` | **non** | Sorties vas_recommender — source des CSV reco/prio/catalogue/exposants |
| `import-reports/` | **non** | Rapports d'audit `data:import` (erreurs de validation) |
| `jobs.json` | **non** | État des jobs du moteur vas_recommender |

Documentation et archives : voir [`docs/`](../docs/) (`analyses/`, `v1legacy/`).

## Flux d'import (generated-only)

`data:import` consomme **uniquement** les sorties de `vas_recommender` sous
`data/recommender/<slug>/generated/<id>/` :

- `interim/catalogue_vas_26.csv` — catalogue produits (datalake)
- `interim/exposants_cible.csv` — exposants (pays, contacts, commerciaux, dossier Calypso, nb éditions)
- `processed/recommendations.csv` — reco + appartenance groupes (`nom_groupe`)
- `processed/priorisation.csv` — priorités exposants

Exceptions (hors génération) :

- `input/images/image_map.csv` + images — jointure produit → image
- `input/sessions/<slug>/groups/*.json` — descriptions + structure groupes (cache LLM versionné)
- `input/sessions/<slug>/taxonomy.json` — taxonomie exposants (seed offline → `taxonomy_term`)
- `input/code_marketing_labels.csv` : nom des cartes par code marketing (nomenclature VAS)
- `input/sessions/<slug>/groups-config.json` — overrides libellés groupes + codes hors salon (back + vas_recommender)
- `input/sessions/<slug>/recommender/*` — entrées fixes du moteur (mapping LLM, catalogue enrichissement)

Sans génération disponible, l'import **échoue** (sauf `--with-bootstrap` qui déclenche le moteur).

## Groupes produits

L'appartenance produit → groupe est importée depuis les caches session
`input/sessions/<slug>/groups/*.json` (structure + descriptions). La génération
initiale passe par `data:provision-session` (datalake + LLM). Fallback déprécié :
`recommendations.csv`.

## Taxonomie exposants

Les libellés secteur/catégorie/domaine sont stockés en base (`taxonomy_term`) et
rechargés offline depuis `input/sessions/<slug>/taxonomy.json` au `db:seed`.

## Prompts d'initialisation

`input/prompts/*.md` contient un **snapshot des dernières versions de prompts
Silmo** (System, Brief 1, Brief 2, Pitch). À la création d'une session
(`createSession`, `db:seed`, `data:create-session`),
`seedPromptsForSession` crée les 4 prompts `isDefault` à partir de ces fichiers
(repli sur `back/prompts/*.md` si absents). Override du dossier :
`COMEXPOSIUM_PROMPTS_INPUT_DIR`.

Pour rafraîchir le snapshot avec l'état courant en base, ré-exporter le contenu
des prompts actifs Silmo vers ces fichiers.

## Provisioning session

```bash
npm run data:create-session -- --label "TRUSTECH 2026" --code-analytique ATRUST26 --salon-name TRUSTECH --year 2026
npm run data:provision-session -- --session silmo-paris-2026 --steps taxonomy,groups --mock
```

## Pré-requis

Voir [`deploy/notes/csv-import-prerequis.md`](../deploy/notes/csv-import-prerequis.md)
et [`vas_recommender/README.md`](../vas_recommender/README.md).

> ⚠️ **Données personnelles** : `exposants_cible.csv` contient des données réelles (contacts, commerciaux).
