# vas_recommender

Moteur de recommandation Comexposium VAS — version **productionnisée** du code de recherche
de l'équipe data science (`datascience/`, laissé intact). Lit le datalake Azure, produit
deux CSV par exposant : `recommendations.csv` (recommandations produits) et `priorisation.csv`
(priorisation des comptes) + `priorisation_metrics.csv` (agrégats par segment).

## Architecture

```
config.py          chemins (INPUT_DIR fixe / WORK_DIR par génération) + creds DATALAKE_SQL_*
generations.py     id horodaté + rétention des générations (data/recommender/<slug>/generated/<id>)
datalake.py        connexion ODBC + 3 requêtes (ventes / prospection / mvp_ai_vas_produit)
extract.py         datalake → <gen>/raw → <gen>/interim       (port de dataset.py)
recommendation.py  interim → <gen>/processed/recommendations.csv (port de modeling/recommendation.py ; filtre stock appliqué par variante klipso après jointure finale — une variante dispo suffit à conserver le code_marketing)
priorisation.py    interim → <gen>/processed/priorisation.csv  (port de modeling/priorisation.py)
pipeline.py        extract → recommendation → priorisation
jobs.py / api.py   service HTTP (FastAPI) : file de jobs + webhook de fin vers le back
session_hooks.py   provisioning des entrées par session à la création d'un salon
cli.py / main.py   CLI `vas_recommender run` / `vas_recommender serve`
```

## Multi-salon

Le moteur travaille sur **une session par run**. Le back lui passe la session à
chaque job (`session`, `session_code_analytique`, `session_slug`, `salon_name`) ;
les variables `VAS_RECOMMENDER_SESSION*` et leurs défauts SILMO ne servent qu'aux
runs CLI lancés sans argument. Chaque session a ses entrées sous
`data/input/sessions/<slug>/` et ses générations sous `data/recommender/<slug>/generated/`.

## Générations

Chaque run écrit dans une **génération** dédiée et autonome :

```
data/
  input/
    sessions/
      silmo-paris-2026/               ← un dossier par session (slug)
        recommender/                  ← FIXE, versionné (mapping LLM, catalogue enrichissement)
        groups-config.json
        groups/
        taxonomy.json
  recommender/
    silmo-paris-2026/
      generated/
        20260529T143052Z-3c5de8/       ← id horodaté UTC → tri lexical = tri chronologique
          raw/  interim/  processed/  ← pipeline complet isolé (reproductible)
```

- `interim/catalogue_vas_26.csv` (catalogue produit reconstruit) est donc snapshoté par génération.
- Rétention : seules les **N dernières** générations sont conservées (défaut 3, env
  `VAS_RECOMMENDER_KEEP_GENERATIONS`) ; la génération courante est toujours protégée.

Le datalake fait foi **dans tous les modes** (comme le back) : les credentials sont lus
depuis l'environnement (`DATALAKE_SQL_SERVER/DATABASE/USER/PASSWORD/ENCRYPT/TRUST_SERVER_CERTIFICATE`,
mêmes noms que le back NestJS). Aucun secret en dur.

## Prérequis

- Python ≥ 3.12
- [Poetry](https://python-poetry.org/) **2.3.4** (le `poetry.lock` est généré avec cette version ; Poetry 1.x ne lit pas correctement le `pyproject.toml` PEP 621)

```bash
# Si `poetry --version` affiche 1.x (souvent via apt) :
curl -sSL https://install.python-poetry.org | POETRY_VERSION=2.3.4 python3 -
# Puis vérifier que ~/.local/bin est avant /usr/bin dans le PATH
poetry --version   # doit afficher 2.3.4
```

## Utilisation (dev)

```bash
poetry install
cp .env.example .env        # puis remplir DATALAKE_SQL_* (cf. back/.env) — chargé automatiquement
# Service HTTP (déclenché par le back : cron / bouton admin)
poetry run vas_recommender serve --port 8000
# — ou — pipeline en one-shot (crée data/recommender/<slug>/generated/<id>/, log l'id en fin de run)
poetry run vas_recommender run
# Rejeu sans datalake : repart de l'interim d'une génération existante (→ nouvelle génération)
poetry run vas_recommender run --from 20260529T143052Z-3c5de8
# Sous-ensemble d'étapes
poetry run vas_recommender run --steps recommendation,priorisation
```

`.env` (gitignored) est chargé automatiquement (python-dotenv) sans écraser les variables déjà
définies — en staging/prod, l'environnement est injecté et aucun `.env` n'est requis.

Variables (sinon flags CLI) : `VAS_RECOMMENDER_DATA_DIR` (racine `data/`, défaut `data` ; les
générations vont sous `<data_dir>/recommender/<slug>/generated/`), `VAS_RECOMMENDER_INPUT_DIR` (racine input, défaut
`<data_dir>/input`), `VAS_RECOMMENDER_CODEMARKETING_CSV` (défaut `<input_dir>/prediction_codemarketing.csv`, global),
`VAS_RECOMMENDER_CATALOGUE_ENRICHISSEMENT_CSV` (défaut `<input_dir>/sessions/<slug>/recommender/input_catalogue_vas.csv`, fallback legacy `input_catalogue_vas_silmo_26.csv`),
`VAS_RECOMMENDER_KEEP_GENERATIONS` (rétention, défaut 3), `VAS_RECOMMENDER_SESSION` (défaut `SILMO PARIS 2026`),
`VAS_RECOMMENDER_SESSION_CODE_ANALYTIQUE` (défaut `ASILMO26` — jointure dossier Calypso),
`VAS_RECOMMENDER_SALON_NAME` (marque du salon pour le filtre datalake, défaut = 1er mot de la session).

`exposants_cible.csv` inclut le profil exposant : pays, contacts, commerciaux, **Identifiant dossier Calypso**
(`fact_ca_commande_kli`), **Id société Klipso** / **Id contact participation Klipso** (`klipso.dossier_exp`)
et **Nb éditions** (éditions distinctes du salon dans les ventes).

## Brancher sur l'import du back (dev)

`<id>` est l'identifiant de génération loggé en fin de `run` (ou renvoyé par le job du service) :

```bash
cd ../back
COMEXPOSIUM_RECO_PRODUITS_CSV=../data/recommender/silmo-paris-2026/generated/<id>/processed/recommendations.csv \
COMEXPOSIUM_PRIO_EXPOSANTS_CSV=../data/recommender/silmo-paris-2026/generated/<id>/processed/priorisation.csv \
  npm run data:import -- --dry-run
```

## Tests

```bash
poetry run pytest        # ou : PYTHONPATH=. python tests/test_pipeline_smoke.py
```

Le smoke test rejoue `recommendation` + `priorisation` sur des fixtures interim synthétiques
(sans datalake). La parité *exacte* avec `datascience/` se vérifie en diffant les sorties des
deux implémentations sur les mêmes interim réels.

## Service HTTP (staging / prod)

`vas_recommender serve` expose une API interne, sans authentification (réseau
interne uniquement) :

| Endpoint | Rôle |
|---|---|
| `POST /jobs` | enfile un calcul pour une session ; `callback_url` = webhook appelé en fin de job |
| `GET /jobs`, `GET /jobs/{id}` | liste et statut des jobs |
| `POST /sessions` | provisionne les entrées d'une nouvelle session (`force` pour régénérer) |
| `GET /health` | liveness |

Le back appelle `POST /jobs` (cron quotidien + bouton admin) et importe la
génération à la réception du webhook. En prod, il tourne dans le conteneur `reco`
(port 8000, réseau Docker interne) : voir [`deploy/README.md`](../deploy/README.md).

Le mapping `prediction_codemarketing.csv` est versionné dans `data/input/` ; sa
régénération est un chantier séparé (voir `tools/code-marketing-matcher/`).
