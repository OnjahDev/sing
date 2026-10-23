# back/

API de la plateforme VAS : NestJS + GraphQL (Apollo) + Prisma sur PostgreSQL,
authentification Better Auth (SSO Microsoft Entra). Expose aussi les scripts CLI
d'import, d'export et de gestion Salesforce.

## Lancer

Depuis la racine du monorepo (voir le [README racine](../README.md)) :

```bash
cp back/.env.example back/.env   # puis renseigner les valeurs
npm run codegen                  # types GraphQL (back/src/generated/graphql.ts)
npm run db:migrate               # prisma migrate dev
npm run db:seed
npm run dev:back                 # nest --watch, port 3000 (PORT)
```

Points d'entrée HTTP :

| Chemin | Rôle |
|---|---|
| `/graphql` | API GraphQL (schéma : [`graphql/schema.graphql`](../graphql/README.md)) |
| `/api/auth/*` | Better Auth (session, SSO Microsoft) |
| `/api/internal/*` | callbacks internes (webhook de fin de job du moteur reco) |

## Configuration

Toutes les variables sont documentées dans [`.env.example`](.env.example) :
PostgreSQL, Better Auth, SSO Entra (`MICROSOFT_*`, `MICROSOFT_TENANT_ID`
obligatoire dès que le SSO est actif), datalake Azure SQL (`DATALAKE_SQL_*`, lecture
seule), chemins de données (`COMEXPOSIUM_*`), moteur reco (`VAS_RECOMMENDER_*`),
Mistral, Salesforce, Klipso, Power BI.

Sans accès au datalake, le back démarre ; les requêtes qui en dépendent renvoient
une erreur explicite.

## Organisation de `src/`

| Module | Rôle |
|---|---|
| `graphql-api/` | resolvers GraphQL |
| `session/` | salons/éditions (`ExpoSession`) : découverte dans le datalake, création, provisioning |
| `auth-scope/` | rôles et périmètre de l'utilisateur dans le contexte GraphQL |
| `app-settings/` | réglages applicatifs et prompts LLM par session |
| `datalake-sql/` | requêtes Azure SQL (ventes, catalogue, référentiel salons) |
| `data-import/` | import des CSV produits par le moteur reco (catalogue, exposants, scores, groupes) |
| `reco/`, `recommendations/` | pilotage du moteur `vas_recommender` (jobs, cron, webhook) et générations de scores |
| `recommended-products/` | mise en forme des produits recommandés (briefs, tâches) |
| `commercial-action-plan/` | briefs et pitchs commerciaux générés par LLM (Brief 1, Brief 2 avec veille web) |
| `llm/`, `mistral/`, `llm-attachments/` | appels LLM Mistral et pièces jointes |
| `salesforce/` | création et mise à jour des tâches Salesforce |
| `klipso/` | export des paniers vers Klipso (API Gaia) |
| `powerbi/` | embed des rapports Power BI |
| `prisma/` | client Prisma |
| `lib/` | utilitaires partagés (chemins de données, session courante, prix…) |
| `generated/` | types GraphQL **générés**, ne pas éditer |

Schéma de données : [`prisma/schema.prisma`](prisma/schema.prisma), migrations dans
`prisma/migrations/`. Prompts par défaut : `prompts/*.md` (repli si
`data/input/prompts/` est absent).

## Migrations

- Modifier `schema.prisma`, puis `npm run db:migrate` en local pour générer la
  migration.
- Relire le SQL généré avant de committer : ne garder que ce qui concerne le
  changement.
- Les environnements déployés n'exécutent que `prisma migrate deploy`.
- Une migration déjà appliquée quelque part ne se modifie plus : en écrire une
  nouvelle.

## Scripts

Import, export, sessions, Salesforce : voir [`scripts/README.md`](scripts/README.md).

## Tests

```bash
npm run test -w back        # Jest, tests unitaires (*.spec.ts à côté du code)
npm run test:e2e -w back
npm run lint -w back
```
