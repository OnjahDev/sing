# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Comexposium VAS (Value Added Services) platform: helps sales reps sell services to trade-show exhibitors, multi-show (SILMO, RETROMOBILE, Wine Paris…). Project docs and code comments are in French.

npm workspaces monorepo (Node ≥ 22, see `.nvmrc`): `back` (NestJS + Apollo GraphQL + Prisma/PostgreSQL), `front` (React 19 + Vite + Apollo Client + shadcn/ui + Tailwind 4 + i18next FR/EN), `graphql` (shared schema + codegen), `cli-admin` (Ink TUI for ops). `vas_recommender/` is a separate Python 3.12 / Poetry 2 project, not a workspace. `datascience/` is the original research code — leave it untouched.

## Commands

From the repo root:

```bash
npm install
npm run codegen        # MUST run after any change to graphql/schema.graphql or graphql/operations/*.graphql
npm run dev            # back :3000 + front :5173 (dev:back / dev:front separately)
npm run build          # codegen + build back, front, cli-admin (this is what CI runs)
npm run lint           # back + front (back's lint script runs eslint --fix)
npm run db:migrate     # prisma migrate dev (local only)
npm run db:seed
npm run db:reset       # local only
```

Local dev is fully dockerized (`docker-compose.dev.yml` + `Dockerfile.dev`, Adminer in `docker-compose.dev.override.yml`), driven by the root `Makefile` (run `make` to list targets). The repo is bind-mounted into the Node containers, so hot reload works and `node_modules` is shared with the host. Ports: front 5173, back 3000, Postgres 5434 (user/password/db `vas`), Adminer 8080, reco 8001 (profile `reco`). Key targets: `make setup` (first time), `make up` / `down` / `logs`, `make migrate` (non-interactive `migrate deploy`), `make migration` (`migrate dev`, to create one), `make seed`, `make test`. Tooling targets run in a throwaway container (`docker compose run --rm --no-deps back …`); inside containers the DB host is `postgres:5432`, not `localhost:5434`.

Tests per workspace:

```bash
npm run test -w back                          # Jest, *.spec.ts colocated with code
npm run test -w back -- src/lib/euro-price.spec.ts   # single file (or -t "<name>")
npm run test:e2e -w back
npm run test -w front                         # Vitest
npm run test -w front -- src/lib/kpi-delta.test.ts  # single file (*.test.ts in src/lib)
npm run test -w cli-admin                     # Vitest
cd vas_recommender && poetry run pytest       # recommender (smoke test on synthetic fixtures, no datalake)
```

Back ESLint is type-aware and needs the Prisma client: run `npm run prisma:generate -w back` first if lint reports unresolved types. CI (`.github/workflows/ci.yml`, legacy `.gitlab-ci.yml`) runs `lint` (non-blocking; diff-scoped vs `dev` on PRs, full on `main`) and `build` in parallel.

Ops scripts (`data:*`, `task:*`, `azure:sql`…) are root npm scripts that forward to `back/scripts/*.ts` via tsx; see `back/scripts/README.md`.

## Architecture

### GraphQL contract is schema-first

`graphql/schema.graphql` is hand-edited and is the single source of truth. `graphql/codegen.ts` generates:
- `back/src/generated/graphql.ts` — types + `typescript-resolvers` for NestJS resolvers.
- `graphql/src/generated/` — client-preset typed documents for the front, built from `graphql/operations/*.graphql`.
- `graphql/src/generated/schema-types.ts` — raw schema types (used for Apollo typePolicies).

The back loads the same `.graphql` file at runtime (`typePaths` in `back/src/app.module.ts`), not code-first. Front queries/mutations are declared in `graphql/operations/<domain>.graphql`, **never inline in the front**. Workflow: edit schema (+ operation) → `npm run codegen` → implement resolver in `back/src/graphql-api/` → consume the typed document in the front. Never edit generated files.

### Back (`back/src`)

- `graphql-api/` holds all resolvers (split as `*-query.resolver.ts`, `*-mutation.resolver.ts`, `*-field.resolver.ts`) plus their services; domain modules (`session/`, `salesforce/`, `klipso/`, `commercial-action-plan/`, `reco/`, `data-import/`, `llm/`/`mistral/`…) provide the underlying logic.
- Multi-tenant by show session (`ExpoSession`): operations take a `sessionId` resolved to a session; the older edition-context util is deprecated. The front stores the active session in the browser (`front/src/lib/active-session-store.ts`).
- Auth: Better Auth with Microsoft Entra SSO, mounted at `/api/auth/*`; roles/scope injected into the GraphQL context by `auth-scope/`. Front guards routes in `front/src/routes/` (authenticated, manager-only).
- Two data sources: PostgreSQL via Prisma (`back/prisma/schema.prisma` is authoritative) and a read-only Azure SQL datalake (`datalake-sql/`). The back still starts without datalake access; dependent queries return explicit errors.
- LLM features (briefs, pitches, emails) use Mistral; default prompts live in `back/prompts/*.md`, overridable per session in DB / `data/input/prompts/`.

### Recommendation pipeline

`vas_recommender` (FastAPI service, `serve` on :8000, or `run` CLI) reads the datalake and writes a timestamped **generation** per session under `data/recommender/<slug>/generated/<id>/{raw,interim,processed}`. The back triggers `POST /jobs` (daily cron + admin button), receives a webhook at `/api/internal/*` when the job finishes, then imports `processed/recommendations.csv` and `priorisation.csv` (`data-import/`, also `npm run data:import`). Per-session inputs live in `data/input/sessions/<slug>/`. Adding a new show: `knowledge/ajout-nouvelle-session.md`.

## Rules that matter

- **Prisma migrations**: change `schema.prisma`, run `npm run db:migrate` locally, review the generated SQL so it only contains your change. Staging/prod only run `prisma migrate deploy`. Never modify a migration that has been applied anywhere — write a new one.
- **Deployment only via `npm run admin` → `deploy`** (cli-admin, on VM `cxpm-vm-ai-dev`), never by running `deploy/*-refresh.sh` by hand. Never use `--reset` on STAGING or PROD (real data is wiped).
- Frontend in local dev: leave `VITE_API_URL` empty; Vite proxies `/api`, `/graphql`, `/static` to the back.

## Where to look

The root `README.md` has a needs → document table. Key ones: `knowledge/data-layer-overview.md` (data model, external sources), `knowledge/note-vigilance-technique.md` (secrets, LLM budget, Salesforce JWT, TLS), `knowledge/salesforce-tasks-lifecycle.md`, `cli-admin/README.md` and `deploy/README.md` (ops), `vas_recommender/README.md`. `.cursor/plans/` contains past implementation plans for context.
