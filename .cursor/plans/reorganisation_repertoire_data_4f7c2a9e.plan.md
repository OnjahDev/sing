---
name: "Réorganisation du répertoire data/"
overview: "Réorganiser data/ : (1) déplacer data/analyses et data/v1legacy sous un nouveau docs/ à la racine ; (2) regrouper les sorties du moteur vas_recommender sous data/recommander/<slug-session>/generated/<id_run>/{raw,interim,processed} (mécanisme de générations + rétention conservés) ; (3) rassembler les entrées sous data/input/ (groups à plat, images depuis items/image) ; (4) remonter seed.json à la racine (data/seed.json). Répercuter tous les changements de chemins dans le code TS (back), Python (vas_recommender), les variables d'env, les Dockerfiles, docker-compose, les scripts de déploiement et la doc. Décisions validées : exhibitor-taxonomy.json et jobs.json restent en place ; seed.json passe à data/seed.json ; slug session active = silmo-paris-2026 (dérivé du nom de session)."
todos:
  - id: slug-helpers
    content: "Ajouter une fonction de slugification de session partagée — slugifySession() (TS, dans back/src/lib/data-paths.ts) et slugify_session() (Python, dans vas_recommender/config.py) — produisant 'silmo-paris-2026' depuis 'SILMO PARIS 2026' (minuscules, accents retirés, non-alphanum → '-')."
    status: pending
  - id: moves
    content: "Déplacements git mv : data/analyses → docs/analyses ; data/v1legacy → docs/v1legacy ; data/groups/group-descriptions/*.json → data/input/groups/*.json ; data/items/image/* → data/input/images/* ; data/seed/seed.json → data/seed.json (supprimer data/seed/) ; supprimer data/groups, data/items vidés ; supprimer les résidus legacy gitignorés data/{raw,interim,processed} et data/generated."
    status: pending
  - id: seed-path
    content: "back/prisma/seed.ts (ligne 18) : SEED_PATH = resolve(__dirname, '../../data/seed/seed.json') → '../../data/seed.json'. Aucun override d'env (chemin codé en dur)."
    status: pending
  - id: back-data-paths
    content: "back/src/lib/data-paths.ts : getItemsImageDir → ../data/input/images ; getDataGroupsDir → ../data/input/groups ; getDataAnalysesDir → ../docs/analyses ; getRecommenderInputDir inchangé."
    status: pending
  - id: back-groups-level
    content: "back/scripts/lib/enrich-product-group-rows.ts (ligne ~38) : supprimer le path.join(groupsDir, 'group-descriptions') — les JSON sont désormais directement sous data/input/groups."
    status: pending
  - id: back-generated-dir
    content: "back/scripts/lib/reco-generation.ts (getDataGeneratedDir) : racine des générations data/generated → data/recommander/<slug>/generated (slug dérivé de COMEXPOSIUM_CURRENT_SESSION), fallback env COMEXPOSIUM_DATA_GENERATED_DIR conservé et prioritaire."
    status: pending
  - id: reco-config
    content: "vas_recommender/config.py : propriété generated_dir = data_dir/'recommander'/<slug>/'generated' (au lieu de data_dir/'generated'). input_dir reste data_dir/'input', jobs.json reste data_dir/'jobs.json'. raw/interim/processed dérivent de work_dir (inchangé)."
    status: pending
  - id: reco-modules
    content: "Vérifier jobs.py / cli.py / generations.py : ils consomment generated_dir / work_dir → aucune logique à changer, juste valider le nouveau chemin + tests vas_recommender/tests (dont test_generations.py)."
    status: pending
  - id: env-examples
    content: "Mettre à jour back/.env.example (commentaires de défauts items/groups/analyses/generated) et vas_recommender/.env.example (générations sous <data_dir>/recommander/<slug>/generated). Aucun nouveau nom d'env requis."
    status: pending
  - id: dockerfile
    content: "back/Dockerfile : COPY data/analyses/ → COPY docs/analyses/ (cible /app/data/analyses conservée) ; COPY data/seed/ ./data/seed/ → COPY data/seed.json ./data/ (cible /app/data/seed.json, alignée sur seed.ts). data/exhibitor-taxonomy.json inchangé."
    status: pending
  - id: compose
    content: "deploy/docker-compose.yml + delivery/overlay/deploy/docker-compose.yml : mounts + envs images (/data/input/images), groups (/data/input/groups), generated (/data/recommander/<slug>/generated)."
    status: pending
  - id: deploy-scripts
    content: "deploy/prod-refresh.sh + deploy/staging-refresh.sh : adapter rsync (items/image → input/images, groups → input/groups) et COMEXPOSIUM_DATA_GENERATED_DIR."
    status: pending
  - id: docs-and-gitignore
    content: ".gitignore (data/generated → data/recommander/*/generated, garder data/jobs.json) ; réécrire data/README.md (dont seed.json → data/seed.json) ; maj data/input/README.txt ; maj deploy/notes/csv-import-prerequis.md, deploy/README.md, delivery/overlay/deploy/README.md, delivery/dist-check.sh, .dockerignore (commentaire seed) ; maj knowledge/note-vigilance-technique.md + delivery/overlay/docs/note-vigilance-technique.md (chemin seed.json) ; vérifier liens dans docs/v1legacy/README.md."
    status: pending
  - id: validate
    content: "Validation : npm run build -w back + lint ; tests Python moteur ; run moteur local → sortie sous data/recommander/silmo-paris-2026/generated/<id>/ ; npm run data:import -- --dry-run (résolution génération + images + groupes)."
    status: pending
---

# Réorganisation du répertoire `data/`

## Contexte & constats

Le code de résolution des chemins est centralisé, ce qui limite les points de
modification :

- **Back (TS)** : `back/src/lib/data-paths.ts` (helpers `getItemsImageDir`,
  `getDataGroupsDir`, `getDataAnalysesDir`, `getRecommenderInputDir`,
  `getDataInputDir`) + `back/scripts/lib/reco-generation.ts`
  (`getDataGeneratedDir`).
- **Moteur (Python)** : `vas_recommender/vas_recommender/config.py`
  (`Config.generated_dir` / `raw_dir` / `interim_dir` / `processed_dir`,
  `build_config`).

Constat important : le moteur **n'écrit pas** dans `data/{raw,interim,processed}`
(ce sont des résidus *legacy* gitignorés d'anciens runs « base mode »). Les
sorties réelles, lues par le back, sont dans `data/generated/<id>/{raw,interim,processed}`
(une génération horodatée par run, rétention des 10 dernières).

## Décisions validées

- **Générations conservées** : on déplace seulement la racine →
  `data/recommander/<slug>/generated/<id_run>/{raw,interim,processed}`.
- **Slug session active** : `silmo-paris-2026`, **dérivé** du nom de session
  (`VAS_RECOMMENDER_SESSION` / `COMEXPOSIUM_CURRENT_SESSION` = `"SILMO PARIS 2026"`).
- **`exhibitor-taxonomy.json`** : reste à la racine `data/` (référentiel back,
  jamais lu par le front, aucune commande de génération — fichier maintenu à la main).
- **`seed.json`** : remonté à la racine → `data/seed.json` (le dossier `data/seed/`
  disparaît).
- **`data/jobs.json`** : reste à `data/jobs.json` (state du moteur).

## Arborescence cible

```
data/
├── exhibitor-taxonomy.json        # inchangé (référentiel back)
├── seed.json                      # ← data/seed/seed.json (remonté à la racine)
├── jobs.json                      # inchangé (state moteur, data_dir/jobs.json)
├── input/
│   ├── recommander/               # inchangé (entrées moteur)
│   │   ├── input_catalogue_vas_silmo_26.csv
│   │   └── prediction_codemarketing.csv
│   ├── groups/*.json              # ← data/groups/group-descriptions/ (niveau supprimé)
│   └── images/                    # ← data/items/image/
│       ├── *.jpg / *.png
│       └── image_map.csv
└── recommander/
    └── silmo-paris-2026/
        └── generated/<id_run>/{raw,interim,processed}

docs/
├── analyses/                      # ← data/analyses/
└── v1legacy/                      # ← data/v1legacy/
```

## Détail par zone

### 1. Slug de session (fonction partagée)

Ajouter `slugifySession(name)` (TS) et `slugify_session(name)` (Python) avec la
même règle (minuscules, suppression des accents, espaces et caractères
non alphanumériques → `-`, dédoublonnage des `-`). Back et moteur doivent
calculer le **même** chemin `data/recommander/silmo-paris-2026/generated/...`.

### 2. Back (TypeScript)

`back/src/lib/data-paths.ts` (changements de défauts uniquement) :

- `getItemsImageDir()` : `../data/items/image` → `../data/input/images`
- `getDataGroupsDir()` : `../data/groups` → `../data/input/groups`
- `getDataAnalysesDir()` : `../data/analyses` → `../docs/analyses`
- `getRecommenderInputDir()` : inchangé (`../data/input/recommander`)

`back/scripts/lib/enrich-product-group-rows.ts` : retirer
`path.join(groupsDir, 'group-descriptions')` (seul endroit qui ajoute ce niveau).

`back/scripts/lib/reco-generation.ts` (`getDataGeneratedDir`) :
`data/generated` → `data/recommander/<slug>/generated` (slug calculé depuis
`COMEXPOSIUM_CURRENT_SESSION`), en gardant l'override `COMEXPOSIUM_DATA_GENERATED_DIR`
prioritaire.

`back/src/app.module.ts` : `ServeStaticModule.rootPath = getItemsImageDir()` →
suit automatiquement (les images servies sur `/static/product-images`
viendront de `data/input/images`). Aucun changement direct.

`back/prisma/seed.ts` (ligne 18) : `SEED_PATH = resolve(__dirname,
'../../data/seed/seed.json')` → `'../../data/seed.json'`. Chemin codé en dur, pas
d'override d'env.

Consommateurs via helpers (aucun changement) : `generated-catalog-import.ts`,
`vas-analysis-csv-import.ts`, `marketing-code-predictions-import.ts`,
`sync-product-groups-from-recommendations.ts`, `import-data.ts`.

### 3. Moteur (Python)

`vas_recommender/config.py` :
- ajouter le slug (dérivé de `session_cible`) ;
- `generated_dir` : `data_dir / "generated"` → `data_dir / "recommander" / <slug> / "generated"` ;
- `input_dir` reste `data_dir / "input"` ; `jobs.json` (dans `jobs.py`) reste
  `base_config.data_dir / "jobs.json"`.

`jobs.py`, `cli.py`, `generations.py` : pas de changement de logique (consomment
`generated_dir` / `work_dir`). Adapter les tests `vas_recommender/tests/`.

### 4. Variables d'environnement

- `back/.env.example` : maj des commentaires de défauts (items/groups/analyses/generated/image_map).
- `vas_recommender/.env.example` : préciser le nouveau chemin de générations.
- Pas de nouveau nom d'env (les overrides existants suffisent).

### 5. Docker / Compose / Déploiement

- `back/Dockerfile` : `COPY data/analyses/` → `COPY docs/analyses/` (cible `/app/data/analyses` conservée pour le défaut runtime).
- `deploy/docker-compose.yml` + `delivery/overlay/deploy/docker-compose.yml` :
  mounts + envs (`/data/input/images`, `/data/input/groups`,
  `/data/recommander/<slug>/generated` pour le volume `reco_generated`).
- `deploy/prod-refresh.sh` / `deploy/staging-refresh.sh` : rsync
  (`data/items/image/` → `data/input/images/`, `data/groups/` → `data/input/groups/`)
  + `COMEXPOSIUM_DATA_GENERATED_DIR`.
- `deploy/notes/csv-import-prerequis.md`, `deploy/README.md`,
  `delivery/overlay/deploy/README.md`, `delivery/dist-check.sh` : maj des chemins.

### 6. Docs & gitignore

- `.gitignore` : `data/generated/`, `data/raw/`, `data/interim/`,
  `data/processed/` → `data/recommander/*/generated/` ; conserver `data/jobs.json`.
- Réécrire `data/README.md` (tableau d'arborescence) et `data/input/README.txt`.
- Vérifier les liens relatifs de `docs/v1legacy/README.md` après déplacement.
- Optionnel : `docs/README.md` décrivant `analyses/` et `v1legacy/`.

## Validation

- `npm run build -w back` + lint TS.
- Tests Python moteur (dont `test_generations.py`).
- Run moteur local → sortie sous `data/recommander/silmo-paris-2026/generated/<id>/`.
- `npm run data:import -- --dry-run` → résolution génération + images + groupes.

## Risques / points d'attention

- Les **images produit** sont servies en continu par le back (ServeStaticModule),
  pas seulement à l'import : bien vérifier le mount `data/input/images` en prod.
- Back et moteur doivent **slugifier identiquement** la session, sinon le back ne
  retrouve pas les générations. Tester l'égalité des chemins.
- Données réelles (PII) dans `exposants_cible.csv` sous les générations : le
  déplacement ne change pas leur statut gitignoré (rester non versionné).
