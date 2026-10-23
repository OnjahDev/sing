---
name: Taxonomie exposants en base
overview: "Migrer la taxonomie exposants (secteur d'implantation, categorie et domaine d'activite) du JSON statique vers une table de reference en base (taxonomy_term), scopee par session et multi-session. La generation (datalake + LLM) tourne in-process dans le back, declenchee par une commande npm synchrone qui cree la session puis genere la taxonomie : elle ecrit directement taxonomy_term ET produit un artefact versionne par session (data/taxonomy/(slug).json) que db:seed recharge offline aux resets. Pas de bouton front ni de job async pour l'instant. La fidelite reste un enum."
todos:
  - id: schema
    content: "Phase 1 : schema Prisma - ajouter TaxonomyDimension + TaxonomyTerm ; passer les 3 champs Exhibitor en String/String[] ; supprimer les 3 enums"
    status: pending
  - id: migration
    content: "Phase 1 : migration Prisma (cree taxonomy_term, convertit les colonnes enum vers text/text[], drop des 3 enums) - SANS appel datalake/LLM dans la migration"
    status: pending
  - id: gen-service
    content: "Phase 1 : TaxonomyGenerationService (back) - SELECT DISTINCT prospection + slug + traduction EN LLM avec cache -> upsert taxonomy_term (BDD) ET ecrit l'artefact data/taxonomy/(slug).json"
    status: pending
  - id: create-session-cli
    content: "Phase 1 : commande npm synchrone (data:create-session) qui cree l'ExpoSession via SessionService.create puis lance la generation de taxonomie (BDD + artefact) ; option pour ne (re)generer que la taxonomie d'une session existante"
    status: pending
  - id: seed-loader
    content: "Phase 1 : chargement offline des artefacts data/taxonomy/*.json vers taxonomy_term dans db:seed (deterministe, survit aux resets) ; generer l'artefact SILMO initial et retirer data/exhibitor-taxonomy.json"
    status: pending
  - id: taxonomy-lib
    content: "Phase 1 : refactor exhibitor-taxonomy.ts (lecture table scopee session, echec sur libelle inconnu)"
    status: pending
  - id: back-labels-search
    content: "Phase 2 : labels + search document + imports + azure-mapping + product-vas-segment + prompts via table"
    status: pending
  - id: graphql
    content: "Phase 3 : schema GraphQL enums vers String + query taxonomy + operations + codegen"
    status: pending
  - id: front
    content: "Phase 3 : front labels/filtres/CSV via query taxonomy ; nettoyage locales ; fidelite inchangee"
    status: pending
  - id: validation
    content: Build + tests + resilience reset (db:reset offline depuis artefacts) + ajout session Trustech via la commande npm sans erreur
    status: pending
isProject: false
---

## Décisions verrouillées

- Modélisation Variante 1 : codes en `String`/`String[]` sur `Exhibitor` + table de lookup `TaxonomyTerm` (pas de FK ni table de jointure).
- `ExhibitorFidelity` reste un enum Prisma (hors périmètre table).
- Import exposants : libellé absent de la taxonomie de la session => echec (la generation est un pre-requis, comme `data:reco`).
- Cycle de vie : la taxonomie est generee une seule fois a l'ajout d'une session (datalake + LLM), PAS au deploiement.
- Declenchement : commande npm one-shot synchrone (PAS de bouton front, PAS d'auto-trigger sur `createSession`, PAS de job async pour l'instant). La commande cree l'`ExpoSession` puis genere la taxonomie dans la foulee. La generation tourne in-process dans le back (acces datalake + Mistral deja disponibles).
- Double ecriture par le service de generation : (1) upsert direct dans `taxonomy_term` (BDD) et (2) ecriture de l'artefact versionne `data/taxonomy/(slug).json`. L'artefact + `db:seed` ne servent qu'a la reproductibilite/reset offline.
- Multi-session : la table `taxonomy_term` contient toutes les sessions (scopee par `sessionId`) ; chaque fichier reste mono-session.
- Persistance : en prod etablie, `prisma migrate deploy` est non destructif -> la table persiste. Les resets (dev, ou prod `--reset`) repeuplent depuis les artefacts via `db:seed`, sans creds datalake ni cout LLM.
- Le JSON `data/exhibitor-taxonomy.json` (mono, SILMO, code en dur) est remplace par `data/taxonomy/silmo-paris-2026.json` genere, puis supprime.
- Consequence assumee : les `code` passent de valeurs curees (`FRAMES_LUXURY`, `STARTUP`) a des slugs derives du libelle (`MONTURES_8_LUXE`, `START_UP`) - sans impact fonctionnel (codes opaques) ; les traductions EN curees sont remplacees par celles du LLM.
- Codes coherents car generation et import lisent le meme libelle prospection (la prospection alimente `exposants_cible.csv`) et appliquent le meme slug ; l'artefact fige ces codes pour les resets.

## Flux cible

```mermaid
flowchart TB
  cli["Commande npm : data:create-session (synchrone)"] --> create["SessionService.create"]
  create --> svc["TaxonomyGenerationService"]
  lake["dwh.mvp_ai_vas_prospection"] -->|"SELECT DISTINCT + slug + EN (LLM, cache)"| svc
  svc -->|"upsert"| term["taxonomy_term (multi-session)"]
  svc -->|"ecrit"| artifact["data/taxonomy/(slug).json (versionne)"]
  artifact -->|"db:seed (reset, offline)"| term
  term --> imp["import exposants (valide + resout code)"]
  term --> api["GraphQL taxonomy(session) + labels back"]
  api --> front["filtres + labels front"]
```

## Pourquoi le front est touche

- `graphql/schema.graphql` expose ces 3 dimensions en enums => deviennent `String` (valeurs dynamiques par session impossibles a enumerer au build).
- `front/src/components/exhibitors/exhibitor-labels.ts` + `front/src/locales/{fr,en}/exhibitors.json` resolvent les libelles via des cles i18n figees par code => les libelles doivent venir de l'API.

## Phase 1 - Socle base + generation (back, livrable seul)

- Schema `back/prisma/schema.prisma` :
  - Ajouter `enum TaxonomyDimension { IMPLANTATION, ACTIVITY_CATEGORY, ACTIVITY_DOMAIN }` et `model TaxonomyTerm` (id, sessionId+relation, dimension, code, labelFr, labelEn, sortOrder, isActive, source, needsReview ; `@@unique([sessionId, dimension, code])`).
  - `Exhibitor` : `implantationSectors String[]`, `activityCategory String?`, `activityDomain String?` (etaient des enums) ; `fidelity` inchange.
  - Supprimer `enum ExhibitorImplantationSector/ActivityCategory/ActivityDomain`.
- Migration Prisma : creer `taxonomy_term`, convertir les colonnes `Exhibitor` enum vers text/text[], drop des 3 enums Postgres. Aucun appel datalake/LLM dans la migration.
- Service de generation `back/src/.../taxonomy-generation.service.ts` (coeur partage) :
  - `SELECT DISTINCT` de `Secteur d'implantation client`, `Domaine d'activite categorie`, `Domaine d'activite` sur `dwh.mvp_ai_vas_prospection` pour la session (acces via `back/src/datalake-sql`).
  - code = slug normalise ; traduction EN par LLM en reutilisant le pattern groupes (`back/scripts/lib/enrich-product-group-rows.ts`, `group-description-llm`, cache JSON sur disque, options `--mock`/`--force`).
  - upsert dans `taxonomy_term` (BDD) ET ecriture de l'artefact `data/taxonomy/(slug).json` (mono-session : `dimension -> [{code, labelFr, labelEn, sortOrder, needsReview}]`).
- Commande npm `back/scripts/create-session.ts` (+ `data:create-session` dans `back/package.json` et racine), synchrone :
  - Args : `--label "<dataLakeSessionLabel>"`, `--code-analytique`, `--salon`, `--year`, `--display-name`, optionnels `--id`, `--previous-session`, `--mock`/`--force` (pour le LLM).
  - Etape 1 : appelle `SessionService.create(...)` (`back/src/session/session.service.ts`, ligne 121) -> cree l'`ExpoSession`.
  - Etape 2 : appelle le `TaxonomyGenerationService` pour la session creee -> upsert `taxonomy_term` + ecrit l'artefact.
  - Option `--taxonomy-only` (ou commande dediee `data:generate-taxonomy --session "<label>"`) pour (re)generer la taxonomie d'une session deja existante sans la recreer.
- Chargement (seed) `back/prisma/seed.ts` : lire tous les `data/taxonomy/*.json` et upsert dans `taxonomy_term` (offline, deterministe, idempotent, scope par session du nom de fichier). S'execute a chaque `db:seed` / reset, sans datalake ni LLM.
- Refactor `back/src/lib/exhibitor-taxonomy.ts` : charger depuis la table (scopee session) au lieu du JSON ; `implantationFromCsv`/`activityCategoryFromCsv`/`activityDomainFromCsv` valident contre la table et echouent sur libelle inconnu (message invitant a (re)generer la taxonomie).
- Initialisation SILMO : lancer une fois la generation pour `"SILMO PARIS 2026"` (`--taxonomy-only`, la session existe deja) -> peuple la table + produit `data/taxonomy/silmo-paris-2026.json` (committe), puis supprimer `data/exhibitor-taxonomy.json`.
- Ops : aucun changement dans `deploy/prod-refresh.sh` cote generation. La taxonomie persiste via les migrations (deploy non destructif) ; sur `--reset`, `db:seed` repeuple depuis les artefacts versionnes (prevoir le sync de `data/taxonomy/` vers /opt, comme l'etape rsync `data/input` existante).

## Phase 2 - Lecture interne back

- `back/src/lib/exhibitor-taxonomy-labels.ts` : libelles depuis la table.
- `back/src/lib/exhibitor-search-document.ts` (via `buildExhibitorSearchPlainText`) : libelles FR/EN depuis la table.
- `back/src/data-import/exhibitors-cible-import.ts` et `exhibitors-catalog-import.ts` : adapter aux codes String + lookup par session.
- `back/src/graphql-api/azure-mapping.ts`, `back/src/graphql-api/product-vas-segment.service.ts`, `back/src/commercial-action-plan/prompt-variables.builder.ts` : resolution via table.

## Phase 3 - GraphQL + front

- `graphql/schema.graphql` : `implantationSectors: [String!]!`, `activityCategory: String`, `activityDomain: String` ; supprimer les 3 enums ; ajouter type `TaxonomyTerm` + query `taxonomy(sessionId, dimension): [TaxonomyTerm!]!`.
- `graphql/operations/exhibitors.graphql` : champs inchanges (desormais String) ; nouvelle operation `taxonomy`.
- `npm run codegen` (regenere `back/src/generated` et `@comexposium_vas/graphql`).
- Front :
  - `front/src/components/exhibitors/exhibitor-labels.ts` : libelles via les termes de l'API (plus via i18n) pour implantation/categorie/domaine ; `fidelityLabel`/`sfStatusLabel` inchanges.
  - `front/src/locales/{fr,en}/exhibitors.json` : retirer les cles `implantation.*` / `activityCategory.*` / `activityDomain.*`.
  - Filtres/affichage : `prioritized-accounts-table.tsx`, `exhibitor-card.tsx`, `exhibitor-identity-grid.tsx`, `salesperson-scored-exhibitor-card.tsx`, `front/src/lib/prioritized-accounts-csv-export.ts` (alimenter listes/labels depuis la query `taxonomy`).
  - `fidelity-badge.tsx` : inchange.

## Validation

- `npm run build` (codegen + back + front) et tests back (`exhibitor-taxonomy`, imports, seed).
- Rollout SILMO : generation one-shot pour `"SILMO PARIS 2026"` -> commit de `data/taxonomy/silmo-paris-2026.json` ; puis `db:reset`/`db:seed` repeuple `taxonomy_term` offline, et `data:import` passe sans erreur de libelle.
- Resilience reset : un `db:reset` (sans datalake/LLM) doit suffire a retrouver une taxonomie complete depuis les artefacts.
- Ajout d'une session (Trustech) via la commande npm : `data:create-session --label "TRUSTECH 2026" ...` -> cree l'`ExpoSession` + peuple `taxonomy_term` + ecrit `data/taxonomy/trustech-2026.json` (a committer) ; import Trustech ensuite sans erreur.
- Le JSON `data/exhibitor-taxonomy.json` est supprime (remplace par les artefacts par session sous `data/taxonomy/`).
