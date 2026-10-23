# vas_recommender — utiliser le moteur comme `datascience/`

`vas_recommender/` est la version productionisée de `datascience/` : **même pipeline, même logique
(reprise verbatim), mêmes CSV**. Les trois mêmes étapes à éditer, une seule commande au lieu de trois
scripts, et les constantes au même endroit.

`datascience/` reste disponible pour l'expérimentation, mais c'est `vas_recommender/` qui part en production.

---

## Correspondance des fichiers

| `datascience/` | `vas_recommender/` |
|---|---|
| `src/dataset.py` | `vas_recommender/extract.py` → `run_extract()` |
| `src/modeling/recommendation.py` | `vas_recommender/recommendation.py` → `run_recommendation()` |
| `src/modeling/priorisation.py` | `vas_recommender/priorisation.py` → `run_priorisation()` |

Les constantes (les paramètres réglables) sont au même endroit, en tête des modules :
- `recommendation.py` : `OBJECTIFS_PARTICIPATION`, `TOP_N_PAR_OBJECTIF` (les groupes `nomGroupeMap` / `horsSalonSousSousFamilles` sont dans `groups-config.json` ; les codes hors salon sont dérivés du catalogue par sous-sous-famille)
- `priorisation.py` : `PROBA_ACHETEUR_VAS`, `PROBA_NON_ACHETEUR_VAS`, `CAP_HISTORIQUE` (l'objectif de CA n'est plus ici : il est porté par le back, `SessionCommercialObjective`)
- `config.py` : `HALF_LIFE` (decay des scores produits) et `MEDIAN_HALF_LIFE` (médiane pondérée de priorisation)
- Seule différence : les constantes "contexte" de `dataset.py` (`SESSION_CIBLE`, `CODE_STAND_NU`,
  `STATUS_EXPOSANTS_CIBLES`) ont migré dans **`config.py`** (elles sont partagées entre étapes).

---

## Installation (une fois)

```bash
cd vas_recommender
poetry install            # crée le venv + deps (pandas, numpy, pyodbc)
cp .env.example .env      # puis remplir DATALAKE_SQL_* (mêmes creds que datascience)
```

Le mot de passe n'est plus en dur dans le code : il vient du `.env` (gitignored).
Les commandes se lancent **depuis `vas_recommender/`** (le `.env` et `../data` y sont résolus).

---

## Lancer le pipeline

Équivalent `datascience/` :
```bash
python src/dataset.py
python src/modeling/recommendation.py
python src/modeling/priorisation.py
```

`vas_recommender/` — une seule commande enchaîne extract → recommendation → priorisation
(en frappant le datalake, comme `dataset.py`) :
```bash
poetry run vas_recommender run
```

Options utiles :
```bash
poetry run vas_recommender run -v                 # logs DEBUG
poetry run vas_recommender run --session "SILMO PARIS 2026"
poetry run vas_recommender run --data-dir ../data   # → ../data/recommender/<slug>/generated/<id>/
```

### Exécution par étape (standalone)

Chaque étape se lance isolément via `--steps`, en correspondance 1:1 avec les trois scripts
`datascience/` :

| `datascience/` | `vas_recommender/` |
|---|---|
| `python src/dataset.py` | `poetry run vas_recommender run --steps extract` |
| `python src/modeling/recommendation.py` | `poetry run vas_recommender run --steps recommendation` |
| `python src/modeling/priorisation.py` | `poetry run vas_recommender run --steps priorisation` |

`--steps` accepte aussi plusieurs étapes : `--steps recommendation,priorisation`.

Lancer un module directement (`python vas_recommender/extract.py`) ne fonctionne pas : les étapes
sont des fonctions `run_xxx(config)` avec imports relatifs. L'exécution passe par la CLI ci-dessus
(ou `python -m vas_recommender.main run --steps extract`).

---

## Itérer sans re-télécharger le datalake à chaque fois

Le datalake est lent (~15-20 s). Approche recommandée (équivalent de l'ancien `dataset.py` lancé une fois,
puis itération sur `recommendation.py`) : utiliser `--steps`.

```bash
# 1x : peuple data/raw + data/interim depuis le datalake
poetry run vas_recommender run --steps extract

# … édition de recommendation.py et/ou priorisation.py …

# rejoue uniquement reco/prio sur l'interim déjà en cache (PAS de datalake)
poetry run vas_recommender run --steps recommendation,priorisation
```

`--steps` accepte n'importe quel sous-ensemble de `extract,recommendation,priorisation`.

> Prévu (pas encore disponible) : un flag `--use-cached-raw` pour rejouer **aussi** `extract` hors-ligne
> en relisant `data/raw/`, sans datalake — utile pour modifier la transformation dans `extract.py`.

---

## Où sont les CSV

`data_dir = ../data` (réglé dans `.env` via `VAS_RECOMMENDER_DATA_DIR`). Depuis `vas_recommender/`,
tout est dans le `data/` du repo, comme dans `datascience/` :

| Dossier | Fichiers | Git |
|---|---|---|
| `data/raw/` | `ventes.csv`, `prospection.csv`, `articles.csv` (dump datalake) | gitignored |
| `data/interim/` | `ventes_interim.csv`, `exposants_cible.csv`, `catalogue_vas_26.csv`, `historiques_ventes_exposants_cible.csv` | gitignored |
| `data/processed/` | `recommendations.csv`, `priorisation.csv`, `priorisation_metrics.csv` | gitignored |
| `data/input/` | `prediction_codemarketing.csv` (le mapping) | **versionné** |

`raw`/`interim`/`processed` sont régénérés à chaque run (gitignored), inspectables directement.
Le mapping `prediction_codemarketing.csv` est **versionné** dans `data/input/` (il était dans
`data/interim/` côté `datascience/`) — toujours disponible, même hors-ligne.

---

## Exploration (notebook / REPL)

Exploration interactive possible : importer les fonctions et les dérouler.

```python
from vas_recommender.config import build_config
from vas_recommender.extract import run_extract
from vas_recommender.recommendation import run_recommendation
from vas_recommender.priorisation import run_priorisation

cfg = build_config()        # lit le .env + data_dir
run_extract(cfg)            # puis charger data/interim/*.csv dans pandas pour explorer
```

Alternative : lancer le pipeline en CLI, puis charger les CSV de `data/interim` / `data/processed`
dans pandas.

---

## Ce qui change (résumé)

1. Le code est dans des **fonctions** `run_xxx(config)` (pas des scripts "à plat") → en notebook, appeler la fonction.
2. Les **chemins** passent par `config` (plus de `"data/..."` en dur) — réglés par `.env`.
3. Les **creds datalake** viennent du `.env` (plus de mot de passe en dur).
4. `log.info(...)` au lieu de `print("✅ ...")`.
5. C'est un **package** : édition dans `vas_recommender/vas_recommender/*.py`.

Périmètre d'édition de la logique algo = `extract.py` / `recommendation.py` / `priorisation.py`.
Les fichiers `config.py`, `pipeline.py`, `jobs.py`, `api.py`, `cli.py` constituent la couche
d'intégration prod (service, file de jobs, API) — à ne pas modifier sauf besoin précis, sous peine
de casser le service.

---

## Avant tout commit

Lancer le test golden-output (il vérifie que la logique reco/prio reste cohérente) :
```bash
poetry run pytest
```
