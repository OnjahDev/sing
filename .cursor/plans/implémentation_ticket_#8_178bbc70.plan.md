---
name: "Implémentation ticket #8"
overview: "Implémenter la refonte des 3 panneaux du ticket #8 (Fiche exposant, Fiche produit VAS, Fiche commercial) en 2 phases : backend (5 nouvelles queries GraphQL adossées aux requêtes Azure A/B/C/D/E/G) puis frontend (refonte des vues, table paginée, popups, badges budget, mock score % et objectif hebdo)."
todos:
  - id: p1-schema
    content: Phase 1 — Étendre `graphql/schema.graphql` (input EditionContextInput, enums BudgetTier/VasLineFilter, 5 nouveaux types et queries)
    status: completed
  - id: p1-azure-services
    content: Phase 1 — Créer `exhibitor-azure.service.ts` + `product-azure.service.ts` (SQL A/B/C/D/E/G via DatalakeSqlService)
    status: completed
  - id: p1-mapping
    content: Phase 1 — Helpers `resolveAzureCompte`, `resolveAzureProductKey`, mapping enums Az→GraphQL (`azure-mapping.ts`)
    status: completed
  - id: p1-resolvers
    content: Phase 1 — Créer 5 resolvers + enregistrement dans `graphql-api.module.ts` (avec scope salesperson)
    status: completed
  - id: p1-config
    content: Phase 1 — Ajouter variables env COMEXPOSIUM_CURRENT_SESSION / PREVIOUS_SESSION + lecture dans ConfigModule
    status: completed
  - id: p1-tests
    content: Phase 1 — Tests unitaires mapping + tests e2e minimaux par query (mock DatalakeSqlService en NODE_ENV=test)
    status: completed
  - id: p1-codegen
    content: Phase 1 — `npm run codegen` + commit du `graphql.ts` régénéré
    status: completed
  - id: p2-graphql-docs
    content: Phase 2 — Ajouter les 5 nouveaux documents `.graphql` (exhibitors / vas / salespeople) + re-codegen
    status: completed
  - id: p2-shared-ui
    content: "Phase 2 — Composants partagés : `BudgetTierBadge`, `ScorePercentBadge` (avec icon warning), `DataTable` minimal, `Dialog` shadcn, helpers mock"
    status: completed
  - id: p2-exhibitor-page
    content: "Phase 2 — Refonte `exhibitor-detail-view.tsx` : 4 sections (identité + performance sessions + non-VAS SILMO 2026 + recos enrichies)"
    status: completed
  - id: p2-product-page
    content: Phase 2 — Ajouter table segmentation audience dans `vas-product-detail-view.tsx`
    status: completed
  - id: p2-salesperson-page
    content: "Phase 2 — Refonte `salesperson-detail-view.tsx` : carte profil + objectif semaine (mock client) + table paginée 'Comptes à traiter' (réutilise `salespersonExhibitors`)"
    status: completed
  - id: p2-i18n
    content: Phase 2 — Clés i18n FR/EN dans namespaces `exhibitors`, `vas`, `salespeople`
    status: completed
isProject: false
---

# Implémentation ticket [#8](https://gitlab.com/code-studio1/customers/comexposium_vas/-/work_items/8)

Document de référence : [`data/input/GRAPHQL_AZURE_SQL_RESOLUTION.md`](data/input/GRAPHQL_AZURE_SQL_RESOLUTION.md). Toile de fond : [`data/input/ANALYSE_NOTEBOOK_DATASCIENCE.md`](data/input/ANALYSE_NOTEBOOK_DATASCIENCE.md).

## 0. Pré-requis transverses

- **Mapping clés Azure** : `Exhibitor.id` côté app = `Id unique SF du compte` (cf. [`back/scripts/lib/exhibitor-import-catalog.ts`](back/scripts/lib/exhibitor-import-catalog.ts)). Côté Azure, la clé jointable est **`Compte`** (raison sociale = `companyName`). On exposera côté resolver une fonction `resolveAzureCompte(exhibitorId)` qui lit `companyName` via Prisma puis l'utilise comme paramètre Azure.
- **Mapping produit Azure** : à valider rapidement (à confirmer en début de phase 1) : `Product.code` ≈ `dim_article.code_marketing` ; sinon fallback sur `Product.nameFr` ↔ `Nom du produit`. Helper `resolveAzureProductKey(productId)`.
- **Sessions courante / précédente** : nouvelles variables env (`COMEXPOSIUM_CURRENT_SESSION="SILMO PARIS 2026"`, `COMEXPOSIUM_PREVIOUS_SESSION="SILMO PARIS 2025"`) injectées via `ConfigModule`, surchargables par `EditionContextInput` GraphQL.
- **Module Azure existant** : on réutilise [`back/src/datalake-sql/datalake-sql.service.ts`](back/src/datalake-sql/datalake-sql.service.ts) et son pool `mssql`. Pas de nouvelle dépendance.

## Phase 1 — Backend GraphQL + Azure SQL

### 1.1. Schéma GraphQL ([`graphql/schema.graphql`](graphql/schema.graphql))

Ajouter `input EditionContextInput`, `enum BudgetTier`, `enum VasLineFilter`, `enum ProductAudienceSegmentSort`, et **5 nouvelles queries** :

```graphql
extend type Query {
  exhibitorFinancialProfile(exhibitorId: ID!, edition: EditionContextInput!): ExhibitorFinancialProfile!
  exhibitorSessionPurchaseRollups(exhibitorId: ID!, first: Int, after: String): ExhibitorSessionRollupConnection!
  exhibitorSessionLineItems(exhibitorId: ID!, session: String!, vasFilter: VasLineFilter, first: Int, after: String): ExhibitorLineItemConnection!
  exhibitorCurrentEditionNonVas(exhibitorId: ID!, edition: EditionContextInput!): ExhibitorNonVasEditionBlock!
  productAudienceSegments(productId: ID!, edition: EditionContextInput!, sort: ProductAudienceSegmentSort = SCORE_DESC): [ProductAudienceSegment!]!
}
```

Types associés : voir §2 du doc de cadrage.

### 1.2. Service Azure dédié

Créer `back/src/graphql-api/exhibitor-azure.service.ts` et `back/src/graphql-api/product-azure.service.ts` qui consomment `DatalakeSqlService` et exposent une méthode par requête A/B/C/D/E/G du doc.

- **SQL A** (tertiles budget) : encapsulée dans une méthode privée mutualisée `loadBudgetTier(session, compte?)`. À court terme on garde la CTE inline dans chaque requête appelante (B, G) ; matérialisation en vue Azure `vw_exhibitor_session_tier` reportée (note `TODO`).
- **SQL B** → `getFinancialProfile(compte, sessionCurrent)`.
- **SQL C** → `getSessionRollups(compte)`.
- **SQL D** → `getSessionLineItems(compte, session, vasFilter)`.
- **SQL E** → `getCurrentEditionNonVas(compte, sessionCurrent, sessionPrevious)`.
- **SQL G** → `getProductAudienceSegments(productKey, sessionScope)` dans `product-azure.service.ts`.

Mapping enums : `Fidélité` (string Azure) → `ExhibitorFidelity` (enum Prisma/GraphQL) via une fonction utilitaire (`back/src/graphql-api/azure-mapping.ts`).

### 1.3. Resolvers

5 nouveaux fichiers sous `back/src/graphql-api/` (pattern existant, cf. [`exhibitor-query.resolver.ts`](back/src/graphql-api/exhibitor-query.resolver.ts) + scope `requireRoleSalesperson`) :

- `exhibitor-financial-profile-query.resolver.ts`
- `exhibitor-session-rollups-query.resolver.ts`
- `exhibitor-session-line-items-query.resolver.ts`
- `exhibitor-current-edition-non-vas-query.resolver.ts`
- `product-audience-segments-query.resolver.ts`

Chacun :
1. Vérifie le scope (réutiliser le pattern de `exhibitor-scored-product-query.resolver.ts` qui contrôle l'appartenance commercial → exposant).
2. Résout `exhibitorId` → `companyName` (Prisma) → passe `compte` au service Azure.
3. Lit la session courante depuis `EditionContextInput` ou config.
4. Pour `productAudienceSegments` : résout `productId` → `Product.code` (Prisma) puis Azure.

Enregistrement dans [`back/src/graphql-api/graphql-api.module.ts`](back/src/graphql-api/graphql-api.module.ts).

### 1.4. Pagination cursor

Pour les 2 connections paginées (`exhibitorSessionPurchaseRollups`, `exhibitorSessionLineItems`) : pagination simple **offset-based encapsulée en cursor opaque** (Buffer base64 `{ offset, key }`), comme déjà fait dans [`exhibitor-scored-product.service.ts`](back/src/graphql-api/exhibitor-scored-product.service.ts) — Azure SQL ne se prête pas bien au keyset sans index dédié sur ces requêtes agrégées.

### 1.5. Tests

- Tests unitaires des helpers de mapping enums (`fr` → `ExhibitorFidelity`) et builders SQL (assertion sur les fragments `mssql.Request().input(...).query(...)`).
- 1 test e2e supertest minimal par query (mockable via `DatalakeSqlService` injecté en mode test, comme actuellement bypass quand `NODE_ENV=test`).

### 1.6. Codegen + diff schéma front

`npm run codegen` à la racine régénère `front/src/generated/graphql.ts` (types) ; documents `.graphql` côté front ajoutés en phase 2.

### Diagramme de flux backend

```mermaid
flowchart LR
  Front -->|"Query GraphQL"| Resolver
  Resolver -->|"resolveAzureCompte / ProductKey"| Prisma[("PostgreSQL\n(Prisma)")]
  Resolver -->|"compte / productCode"| AzureSvc[ExhibitorAzureService / ProductAzureService]
  AzureSvc -->|"mssql Request"| DatalakeSvc[DatalakeSqlService]
  DatalakeSvc -->|"SQL A/B/C/D/E/G"| Azure[("Azure SQL\nLakeHouseProd.dwh")]
  Azure --> DatalakeSvc --> AzureSvc --> Resolver --> Front
```

## Phase 2 — Frontend (refonte UI)

### 2.1. Documents `.graphql` + hooks

Ajouter dans [`front/src/graphql/exhibitors.graphql`](front/src/graphql/exhibitors.graphql), [`vas.graphql`](front/src/graphql/vas.graphql), [`salespeople.graphql`](front/src/graphql/salespeople.graphql) les 5 nouvelles queries (variables typées). Re-codegen.

### 2.2. Composants UI partagés à créer

Sous `front/src/components/ui/` ou dossiers domaine :

- `budget-tier-badge.tsx` (LOW/MEDIUM/HIGH) — pendant de [`fidelity-badge.tsx`](front/src/components/exhibitors/fidelity-badge.tsx).
- `score-percent-badge.tsx` : pourcentage **mocké côté front** + icône `lucide-react/AlertTriangle` en tooltip « Donnée mockup en attente du pipeline analytique ».
- `data-table.tsx` (table paginée minimaliste, basée sur shadcn pattern, sans dépendance @tanstack si pas déjà installée — sinon ajout).
- `dialog.tsx` shadcn (popup détail produits par session) ou réutilisation de `sheet.tsx` existant.
- Helper `front/src/lib/mock-score-percent.ts` : génère un % stable par paire (exhibitorId, productId) via hash → garantit l'idempotence du mock.

### 2.3. Fiche exposant — [`exhibitor-detail-view.tsx`](front/src/components/exhibitors/exhibitor-detail-view.tsx)

Restructurer en 4 sections (top → bottom) :

1. **Identité** (existant) : nom, fidélité, activité, commercial responsable.
2. **Performance sessions précédentes** (nouveau, `useQuery(ExhibitorFinancialProfile)` + `useQuery(ExhibitorSessionPurchaseRollups)`) :
   - KPIs : CA total, `BudgetTierBadge`, `FidelityBadge`, nb sessions distinctes.
   - Table expand des sessions (Session, nb produits, CA) — bouton « voir produits » → popup `ExhibitorSessionLineItemsDialog` (`useQuery(ExhibitorSessionLineItems)`).
3. **SILMO 2026 — non-VAS** (nouveau, `useQuery(ExhibitorCurrentEditionNonVas)`) : nb produits, CA, % évolution N-1 (flèche up/down), bouton expand → popup réutilisant `ExhibitorSessionLineItemsDialog` avec `vasFilter: NON_VAS_ONLY`.
4. **Recommandations VAS** (refonte de `ExhibitorScoredProductsSection`) : ajout colonnes Rang, Type, Prix, **Score % mock** (avec icône warning), boutons action (à définir, placeholder).

### 2.4. Fiche produit VAS — [`vas-product-detail-view.tsx`](front/src/components/vas/vas-product-detail-view.tsx)

Conserver l'existant (image, titre, prix, description) ; ajouter en bas une **table segmentation** (`useQuery(ProductAudienceSegments)`) triée par score desc, colonnes : `BudgetTierBadge`, `FidelityBadge`, nb exposants segment, score, nb acheteurs.

### 2.5. Fiche commercial — [`salesperson-detail-view.tsx`](front/src/components/salespeople/salesperson-detail-view.tsx)

1. **Carte profil** (existant).
2. **Objectif de la semaine** (nouveau, **mock pur client**) : composant `salesperson-weekly-objective-card.tsx` consommant `front/src/lib/mock-weekly-objective.ts` (fixture déterministe par `salespersonId` + semaine ISO).
3. **Comptes à traiter** : remplacer `SalespersonAssignedExhibitorsSection` (liste cartes) par une **table paginée** réutilisant **la même query `salespersonExhibitors`** (cf. réponse user) — colonnes : Rang, Nom, Domaine, Espérance de gain (€ mock via helper), `BudgetTierBadge` mock, `FidelityBadge` (réel depuis `Exhibitor.fidelity`), action « voir détail » → route exposant.

### 2.6. i18n

Ajouter les clés sous `front/src/locales/fr/{exhibitors,vas,salespeople}.json` et leur miroir `en/`.

### Découpage suggéré en MR
- **MR 1 (Phase 1)** : schéma + 5 resolvers + services Azure + tests.
- **MR 2 (Phase 2.a)** : composants UI partagés + Fiche exposant.
- **MR 3 (Phase 2.b)** : Fiche produit VAS + Fiche commercial.

## Décisions reportées (TODO post-MVP)

- Vue Azure `vw_exhibitor_session_tier` à matérialiser côté DBA pour mutualiser la CTE de tertiles entre B/G (perf).
- Score % et hover « 4/7 » : remplacer le mock front par les colonnes réelles ajoutées au dump analytique.
- Espérance de gain € : remplacer le mock par une vraie source (formule métier + table de lien commercial ↔ compte côté Azure ou Salesforce).
- Objectif hebdo : décider si on persiste un jour (table app PostgreSQL ou Salesforce).
