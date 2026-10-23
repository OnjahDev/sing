---
name: "Service back d'ajout de session (provisioning données spécifiques)"
overview: "Mettre en place côté back un service de provisioning de session qui, à partir d'une ExpoSession (sessionId), crée les données aujourd'hui hardcodées pour SILMO PARIS 2026. Deux traitements au scope : (1) génération de la taxonomy exposants (migration des 3 enums Prisma vers une table taxonomy_term scopée session + artefact JSON rechargeable), (2) génération des descriptions de groupes (process LLM existant rendu session-scopé). Les artefacts spécifiques à une session vivent sous data/input/sessions/<slug>/{taxonomy.json, groups/*.json}. Un orchestrateur SessionProvisioningService + commande npm enchaîne SessionService.create puis les étapes de provisioning. Les hooks vas_recommender (prediction_codeMarketing, input_catalog) sont prévus comme points d'extension mais hors scope (équipe ds). Scope strictement back ; front traité ultérieurement."
todos:
  - id: data-paths
    content: "Phase 0 : data-paths.ts — ajouter getSessionInputDir(sessionId)/getSessionTaxonomyFile(sessionId)/getSessionGroupsDir(sessionId) sous data/input/sessions/<slug>/ ; migrer (git mv) data/input/groups/*.json -> data/input/sessions/silmo-paris-2026/groups/ ; adapter enrich-product-group-rows.ts pour le dossier scopé session"
    status: pending
  - id: schema
    content: "Phase 1 : schema Prisma — ajouter enum TaxonomyDimension + model TaxonomyTerm (scopé sessionId) ; passer Exhibitor.implantationSectors String[] / activityCategory String? / activityDomain String? ; supprimer les 3 enums ExhibitorImplantationSector/ActivityCategory/ActivityDomain (fidelity reste enum)"
    status: pending
  - id: migration
    content: "Phase 1 : migration Prisma — créer taxonomy_term, convertir les colonnes Exhibitor enum -> text/text[], drop des 3 enums. Aucun appel datalake/LLM dans la migration"
    status: pending
  - id: taxonomy-lib
    content: "Phase 1 : refactor exhibitor-taxonomy.ts + exhibitor-taxonomy-labels.ts — résolution label->code et code->labels depuis taxonomy_term scopé session (au lieu de data/exhibitor-taxonomy.json) ; échec explicite sur libellé inconnu ; adapter buildExhibitorSearchPlainText et les imports exposants (cible + catalog)"
    status: pending
  - id: taxonomy-gen-service
    content: "Phase 2 : TaxonomyProvisioningService — SELECT DISTINCT des 3 dimensions sur dwh.mvp_ai_vas_prospection (via DatalakeSqlService + nouvelle query), slug du code, traduction EN par LLM avec cache disque, upsert taxonomy_term ET écriture de l'artefact data/input/sessions/<slug>/taxonomy.json. Options mock/force"
    status: pending
  - id: groups-gen-service
    content: "Phase 2 : rendre le provisioning groupes session-scopé — syncProductGroupsFromRecommendations reçoit/propage sessionId (cache groupes scopé, importProductGroupsFromCsv scopé, deactivateAbsentGroups scopé session). Réutilise le process LLM existant"
    status: pending
  - id: orchestrator
    content: "Phase 3 : SessionProvisioningService (orchestrateur) — provision(sessionId, { steps, mock, force }) enchaîne taxonomy puis groups ; points d'extension reco (prediction_codeMarketing, input_catalog) déclarés mais non implémentés"
    status: pending
  - id: cli
    content: "Phase 3 : commandes npm — data:create-session (SessionService.create + provisioning) et data:provision-session (session existante, --steps taxonomy,groups, --mock/--force, --taxonomy-only)"
    status: pending
  - id: seed-loader
    content: "Phase 4 : db:seed charge tous les data/input/sessions/*/taxonomy.json -> upsert taxonomy_term (offline, idempotent, survit aux resets) ; générer l'artefact SILMO initial puis retirer data/exhibitor-taxonomy.json"
    status: pending
  - id: ops
    content: "Phase 4 : déploiement — rsync data/input/sessions/ vers le volume data (docker-compose mounts + prod/staging-refresh.sh) ; doc data/README.md + data/input/README.txt + back/scripts/README.md"
    status: pending
  - id: validation
    content: "Phase 5 : build + lint + tests back (exhibitor-taxonomy, imports) ; reset offline reconstruit taxonomy_term depuis artefacts ; data:provision-session sur une 2e session (ex. TRUSTECH) sans erreur ; data:import passe sans erreur de libellé"
    status: pending
isProject: false
---

# Service back d'ajout de session — provisioning des données spécifiques

## Objectif & cadrage

Aujourd'hui plusieurs données « spécifiques session » sont **hardcodées pour
SILMO PARIS 2026** : les 3 dimensions de taxonomy (enums Prisma +
`data/exhibitor-taxonomy.json`) et les descriptions de groupes
(`data/input/groups/*.json`, à plat, non scopées session).

On met en place côté **back** un **service de provisioning de session** qui, à
partir d'une `ExpoSession` (sessionId), génère ces données. Deux traitements au
scope immédiat :

1. **Création de la taxonomy** — process **nouveau** à construire (depuis le
   sessionId / le label datalake).
2. **Création des descriptions de groupes** — process **existant**
   (`syncProductGroupsFromRecommendations`, appel LLM) à rendre **session-scopé**.

Les artefacts spécifiques à une session sont rangés sous :

```
data/input/sessions/<slug>/
├── taxonomy.json          # 3 dimensions générées (rechargé au reset par db:seed)
└── groups/
    └── <group-key>.json   # cache descriptions FR/EN (consommé à data:import)
```

Le service appellera **plus tard** ce qu'il faut côté `vas_recommender`
(`prediction_codeMarketing`, éventuellement `input_catalog`) : ces hooks sont
**déclarés comme points d'extension mais hors scope** (équipe branche `ds`).

Périmètre : **back uniquement**. Le front (labels via API au lieu de i18n,
enums GraphQL → String, query `taxonomy`) sera traité ultérieurement, dans une
itération dédiée.

## État des lieux (analyse du code)

- **Taxonomy** : 3 enums Prisma (`ExhibitorImplantationSector`,
  `ExhibitorActivityCategory`, `ExhibitorActivityDomain`) dans
  `back/prisma/schema.prisma`. Source des libellés : `data/exhibitor-taxonomy.json`
  (mono-session) chargé par `loadExhibitorTaxonomy()` dans
  `back/src/lib/exhibitor-taxonomy.ts`. Résolution label→code à l'import via
  `implantationFromCsv` / `activityCategoryFromCsv` / `activityDomainFromCsv`
  (`back/src/data-import/exhibitors-cible-import.ts`). Labels FR/EN aussi exposés
  par `back/src/lib/exhibitor-taxonomy-labels.ts` et utilisés par
  `buildExhibitorSearchPlainText`. La **fidélité reste un enum** (hors périmètre)
  et n'est pas dérivée de la taxonomy (cf. `fidelityFromProspectionHistorique`).
- **Groupes** : le process existe déjà. `back/scripts/import-product-groups.ts`
  (`npm run data:import-groups`) → `syncProductGroupsFromRecommendations`
  (`back/scripts/lib/`) qui (a) extrait les groupes depuis `recommendations.csv`
  (`buildProductGroupSeed`), (b) enrichit les descriptions via LLM avec cache
  disque (`enrich-product-group-rows.ts` → `group-description-llm.ts` +
  `group-description-cache.ts`, dossier `getDataGroupsDir()` =
  `data/input/groups`), (c) importe dans `ProductGroup`
  (`importProductGroupsFromCsv`, déjà paramétrable par `sessionId` mais non
  alimenté ici). ⚠️ `deactivateAbsentGroups` ne filtre pas par `sessionId`
  aujourd'hui (dette multi-tenant à corriger dans l'étape groupes).
- **Datalake** : accès via `DatalakeSqlService` (NestJS) + `npm run azure:sql`.
  Table prospection `[dwh].[mvp_ai_vas_prospection]`, colonnes pertinentes :
  `[Session]` (= `dataLakeSessionLabel`), `[Secteur d'implantation client]`,
  `[Domaine d'activité catégorie]`, `[Domaine d'activité]`.
- **Session** : `SessionService.create(input)`
  (`back/src/session/session.service.ts`) crée l'`ExpoSession` (id = slug). Il
  n'existe **aucun** orchestrateur qui crée les données spécifiques d'une session.
- **Seed** : `back/prisma/seed.ts` seede les sessions SILMO 2025/2026, prompts,
  settings, users. Pas de taxonomy.
- **Multi-tenant** : `ProductGroup`, `Product`, `Exhibitor`, etc. portent déjà
  `sessionId`. La taxonomy est le dernier référentiel encore mono-session.

## Flux cible

```mermaid
flowchart TB
  cli["npm run data:create-session / data:provision-session"] --> create["SessionService.create (si absente)"]
  create --> orch["SessionProvisioningService.provision(sessionId, steps)"]
  orch --> taxStep["étape taxonomy"]
  orch --> grpStep["étape groups"]
  lake["dwh.mvp_ai_vas_prospection [Session]"] -->|"SELECT DISTINCT + slug + EN (LLM, cache)"| taxStep
  taxStep -->|"upsert"| term["taxonomy_term (multi-session)"]
  taxStep -->|"écrit"| artTax["data/input/sessions/&lt;slug&gt;/taxonomy.json"]
  artTax -->|"db:seed (reset, offline)"| term
  reco["recommendations.csv (vas_recommender)"] --> grpStep
  grpStep -->|"LLM + cache"| artGrp["data/input/sessions/&lt;slug&gt;/groups/*.json"]
  grpStep -->|"upsert (scopé session)"| pg["ProductGroup"]
  artGrp -->|"data:import"| pg
  orch -. "hooks futurs (ds)" .-> reco2["prediction_codeMarketing / input_catalog"]
  term --> imp["import exposants (résout code par session)"]
```

**Asymétrie assumée entre les 2 étapes** (différence de nature) :

- **Taxonomy** : l'artefact `taxonomy.json` est la **source de vérité offline**.
  Généré une fois à l'ajout de session (datalake + LLM) ; rechargé dans
  `taxonomy_term` par `db:seed` à chaque reset (sans datalake ni coût LLM). La
  table persiste en prod via les migrations non destructives.
- **Groupes** : la table `ProductGroup` est **reconstruite à chaque
  `data:import`** depuis `recommendations.csv` + le cache de descriptions.
  L'étape de provisioning « groupes » produit donc surtout le **cache de
  descriptions** (artefact `groups/*.json`). Conséquence d'ordonnancement :
  l'étape groupes **dépend de la sortie `recommendations.csv`** du
  `vas_recommender` (le regroupement `nom_groupe` en provient), alors que la
  taxonomy ne dépend que de la prospection. L'orchestrateur doit donc permettre
  de lancer les étapes **indépendamment**.

## Décisions à verrouiller

- Arborescence par session : `data/input/sessions/<slug>/taxonomy.json` et
  `data/input/sessions/<slug>/groups/*.json` (proposition utilisateur retenue).
- Modélisation taxonomy (reprise du plan précédent) : codes en `String`/`String[]`
  sur `Exhibitor` + table de lookup `taxonomy_term` (pas de FK ni table de
  jointure). `fidelity` reste un enum Prisma.
- `code` = slug normalisé du libellé prospection (ex. `MONTURES_8_LUXE`), figé
  dans l'artefact pour les resets. Codes curés (`FRAMES_LUXURY`, …) abandonnés —
  sans impact fonctionnel (codes opaques). EN curés remplacés par LLM.
- Import exposants : libellé absent de la taxonomy de la session ⇒ **échec**
  (la génération est un pré-requis, comme `data:reco`).
- Multi-session : `taxonomy_term` contient toutes les sessions (scopée
  `sessionId`) ; chaque fichier reste mono-session.
- Hooks `vas_recommender` : **interface déclarée, non implémentée** (ds).
- Front : hors scope de ce plan.

## Phase 0 — Arborescence par session (chemins data)

- `back/src/lib/data-paths.ts` : ajouter
  - `getSessionInputDir(sessionId)` → `data/input/sessions/<slug>`
  - `getSessionTaxonomyFile(sessionId)` → `.../taxonomy.json`
  - `getSessionGroupsDir(sessionId)` → `.../groups`
  - conserver `getDataGroupsDir()` (déprécié) le temps de la migration, ou le
    rebrancher sur la session par défaut.
- Migration des fichiers existants (git mv) :
  `data/input/groups/*.json` → `data/input/sessions/silmo-paris-2026/groups/`.
- `back/scripts/lib/enrich-product-group-rows.ts` : `groupsDir` devient
  `getSessionGroupsDir(sessionId)` (propagé depuis l'appelant).
- Override d'env : prévoir `COMEXPOSIUM_DATA_SESSIONS_DIR` (défaut
  `data/input/sessions`) pour le déploiement.

## Phase 1 — Socle taxonomy en base

- `back/prisma/schema.prisma` :
  - `enum TaxonomyDimension { IMPLANTATION ACTIVITY_CATEGORY ACTIVITY_DOMAIN }`.
  - `model TaxonomyTerm { id, sessionId + relation ExpoSession (onDelete: Cascade),
    dimension TaxonomyDimension, code, labelFr, labelEn, sortOrder Int @default(0),
    isActive Boolean @default(true), source String?, needsReview Boolean @default(false),
    createdAt, updatedAt ; @@unique([sessionId, dimension, code]) ;
    @@index([sessionId, dimension]) ; @@map("expo_taxonomy_term") }`. Ajouter la
    relation inverse `taxonomyTerms TaxonomyTerm[]` sur `ExpoSession`.
  - `Exhibitor` : `implantationSectors String[]`, `activityCategory String?`,
    `activityDomain String?` (étaient enums). `fidelity` inchangé.
  - Supprimer `enum ExhibitorImplantationSector / ExhibitorActivityCategory /
    ExhibitorActivityDomain`.
- Migration Prisma (sans datalake/LLM) : créer `expo_taxonomy_term` ; convertir
  les colonnes `expo_exhibitor` enum → `text` / `text[]` (cast des valeurs
  existantes vers les futurs codes-slug — ou repeuplement par réimport assumé) ;
  drop des 3 types enum Postgres.
- Refactor lecture taxonomy (cœur Phase 1) :
  - `back/src/lib/exhibitor-taxonomy.ts` : remplacer `loadExhibitorTaxonomy()`
    (lecture JSON) par `loadSessionTaxonomy(prisma, sessionId)` qui charge les
    `taxonomy_term` de la session et expose les maps label→code et code→labels
    par dimension. `implantationFromCsv` / `activityCategoryFromCsv` /
    `activityDomainFromCsv` résolvent contre la table (échec sur libellé inconnu,
    message invitant à (re)générer la taxonomy). `fidelity` géré à part (labels
    en constante).
  - `back/src/lib/exhibitor-taxonomy-labels.ts` + `buildExhibitorSearchPlainText`
    : libellés depuis les maps de session.
  - `back/src/data-import/exhibitors-cible-import.ts` et
    `exhibitors-catalog-import.ts` : charger la taxonomy de la session
    (`sessionId` déjà disponible) au lieu de `loadExhibitorTaxonomy()` ; types
    `String[]`/`String` au lieu des enums.

## Phase 2 — Générateurs (les 2 traitements)

### 2a. TaxonomyProvisioningService (nouveau)

- Emplacement : `back/src/session/provisioning/taxonomy-provisioning.service.ts`
  (+ version « lib » réutilisable par les scripts, à la manière de
  `back/scripts/lib`).
- Source : nouvelle query `taxonomy-distinct-by-session.query.ts`
  (`back/src/datalake-sql/`) — `SELECT DISTINCT` des libellés non vides des 3
  colonnes sur `[dwh].[mvp_ai_vas_prospection]` filtré par `[Session] = @session`
  (3 sous-requêtes ou UNION ALL avec un discriminant de dimension). Exécution via
  `DatalakeSqlService.runQuery` (ou pool standalone côté script, comme
  `azure-sql-exec.ts`).
- Traitement par dimension :
  - `code` = slug normalisé du libellé (réutiliser `slugKey`/`slug-key.ts`).
  - `labelFr` = libellé prospection ; `labelEn` = traduction LLM avec cache
    disque (réutiliser le pattern groupes : cache JSON par session, options
    `--mock`/`--force`, fallback si pas de clé Mistral).
  - `sortOrder` = ordre stable (tri libellé), `needsReview` selon confiance.
- Double écriture : upsert `taxonomy_term` (scopé session) **et** écriture de
  l'artefact `data/input/sessions/<slug>/taxonomy.json`
  (`{ sessionId, generatedAt, dimensions: { IMPLANTATION:[…], ACTIVITY_CATEGORY:[…],
  ACTIVITY_DOMAIN:[…] } }`).

### 2b. Provisioning des groupes (existant, rendu session-scopé)

- `back/scripts/lib/sync-product-groups-from-recommendations.ts` : ajouter
  `sessionId` aux options ; le propager à `enrichProductGroupRows`
  (`groupsDir = getSessionGroupsDir(sessionId)`) et à `importProductGroupsFromCsv`
  (`sessionId`).
- `back/src/data-import/product-groups-import.ts` : `deactivateAbsentGroups`
  doit filtrer par `sessionId` (corrige la dette multi-tenant) ;
  `importProductGroupsFromCsv` scope déjà via `sessionId`.
- Le LLM + cache restent ceux d'aujourd'hui (`group-description-llm.ts`,
  `group-description-cache.ts`), seul le dossier de cache devient session-scopé.

## Phase 3 — Orchestrateur + commandes

- `SessionProvisioningService`
  (`back/src/session/provisioning/session-provisioning.service.ts`) :
  - `provision(sessionId, { steps?: ('taxonomy'|'groups')[], mock?, force?,
    recommendationsPath? })`.
  - `taxonomy` : appelle `TaxonomyProvisioningService` (sans dépendance reco).
  - `groups` : appelle `syncProductGroupsFromRecommendations` (nécessite
    `recommendations.csv` ; résolution via `findLatestGeneration()` si non fourni).
  - Hooks futurs `reco` (prediction_codeMarketing, input_catalog) : méthodes/TODO
    déclarés, non implémentés (interface stable pour l'équipe ds).
- Commandes npm (back + racine) :
  - `back/scripts/create-session.ts` → `data:create-session` : args `--label`,
    `--code-analytique`, `--salon`, `--year`, `--display-name`, optionnels
    `--id`, `--previous-session`, `--mock`/`--force`, `--steps`. Étape 1
    `SessionService.create`, étape 2 `provision(...)`.
  - `back/scripts/provision-session.ts` → `data:provision-session` : provisionne
    une session **déjà existante** (`--session <id|label>`, `--steps
    taxonomy,groups`, `--taxonomy-only`, `--mock`/`--force`). Sert aussi à
    (re)générer la taxonomy SILMO initiale.
  - Câbler les scripts NestJS standalone (contexte d'app ou Prisma + services
    instanciés, cf. `repl.ts` / scripts existants).

## Phase 4 — Seed offline + ops

- `back/prisma/seed.ts` : nouvelle étape `seedTaxonomyFromArtifacts` qui lit tous
  les `data/input/sessions/*/taxonomy.json` et upsert `taxonomy_term` (offline,
  idempotent, scope par `sessionId` du fichier). S'exécute à chaque
  `db:seed`/`db:reset` sans datalake ni LLM.
- Initialisation SILMO : lancer une fois `data:provision-session --session
  silmo-paris-2026 --taxonomy-only` → peuple `taxonomy_term` + produit
  `data/input/sessions/silmo-paris-2026/taxonomy.json` (committé). Puis supprimer
  `data/exhibitor-taxonomy.json`.
- Déploiement : étendre le rsync `data/input` existant pour inclure
  `data/input/sessions/` (mounts `deploy/docker-compose.yml` +
  `delivery/overlay/deploy/docker-compose.yml`, scripts
  `deploy/prod-refresh.sh` / `staging-refresh.sh`). Taxonomy persiste via
  `prisma migrate deploy` ; sur `--reset`, `db:seed` repeuple depuis les
  artefacts.
- Doc : `data/README.md`, `data/input/README.txt`, `back/scripts/README.md`.

## Phase 5 — Validation

- `npm run build -w back` + `npm run lint`.
- Tests back : adapter `exhibitor-taxonomy.spec.ts` (lecture table),
  `exhibitors-cible-import.spec.ts`, `product-groups-import.spec.ts`.
- Résilience reset : `db:reset` (offline) reconstruit `taxonomy_term` complet
  depuis les artefacts.
- Ajout d'une 2e session de bout en bout : `data:create-session --label
  "TRUSTECH 2026" …` (ou `data:provision-session` si déjà créée) →
  `taxonomy_term` peuplé + `data/input/sessions/trustech-2026/taxonomy.json`
  écrit ; `data:import` ensuite sans erreur de libellé.

## Hors scope (itérations suivantes)

- **Front** : enums GraphQL → `String`, query `taxonomy(sessionId, dimension)`,
  labels via API (au lieu de i18n), filtres/CSV. Couvert par le plan précédent
  `taxonomie_exposants_en_base_58f3f83d` (Phase 3 « GraphQL + front »).
- **vas_recommender** : génération `prediction_codeMarketing`, `input_catalog`
  (équipe ds) — branchés via les hooks de `SessionProvisioningService`.
- **Front d'ajout de session** (bouton/UI) : à prévoir après le service back.
