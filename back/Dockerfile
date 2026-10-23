# syntax=docker/dockerfile:1.7

# === Builder ===
FROM node:22-alpine AS builder
WORKDIR /app

# Outils pour les modules natifs éventuels (bcrypt, etc.)
RUN apk add --no-cache python3 make g++

# Manifests workspace (pour cache npm ci)
COPY package.json package-lock.json ./
COPY back/package.json ./back/
COPY front/package.json ./front/
COPY graphql/package.json ./graphql/

# Sources nécessaires AVANT npm ci :
# - graphql/ pour le codegen partagé
# - back/prisma pour le postinstall (prisma generate)
COPY graphql/ ./graphql/
COPY back/prisma/ ./back/prisma/
COPY back/prisma.config.ts ./back/

# Install toutes les deps (workspaces inclus)
RUN npm ci

# Reste du back
COPY back/ ./back/

# Codegen GraphQL puis build NestJS
RUN npm run codegen && npm run build -w back

# === Runtime ===
FROM node:22-alpine AS runtime
WORKDIR /app

# Outils requis par npm ci pour les modules natifs prod (sinon enlever)
RUN apk add --no-cache python3 make g++ wget && \
    addgroup -S app && adduser -S -G app -h /app app && \
    chown -R app:app /app && \
    # /data sera mount-targeté par compose (/data/input/sessions/…, /data/input, …).
    # data:provision-session / data:import écrivent les caches groupes sous sessions/<slug>/groups/.
    mkdir -p /data && chown app:app /data

USER app

# Manifests workspace pour install prod-only
COPY --chown=app:app package.json package-lock.json ./
COPY --chown=app:app back/package.json ./back/
COPY --chown=app:app back/prisma/ ./back/prisma/
COPY --chown=app:app back/prisma.config.ts ./back/

# Install prod deps du back uniquement
RUN npm ci --omit=dev --workspace=back && npm cache clean --force

# Récupère le client Prisma généré dans le builder (postinstall ne le refait pas en omit=dev)
COPY --chown=app:app --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=app:app --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Code compilé
COPY --chown=app:app --from=builder /app/back/dist ./back/dist

# Scripts utilitaires (data:import, data:export-prompts, etc — exécutés
# via tsx au runtime). Ils importent depuis ../src/{lib,data-import,datalake-sql,
# graphql-api,mistral,prisma,salesforce}/* — on copie tout back/src/ en TS source
# plutôt que de chasser sous-dir par sous-dir au gré des nouveaux scripts.
COPY --chown=app:app back/scripts/ ./back/scripts/
COPY --chown=app:app back/src/ ./back/src/

# Schéma GraphQL (chargé au runtime par NestJS via getGraphqlSchemaPath)
COPY --chown=app:app graphql/schema.graphql ./graphql/

# Données de seed (lu par prisma/seed.ts depuis /app/data/seed.json)
COPY --chown=app:app data/seed.json ./data/

# Prompts par défaut (system + action-plan brief1/brief2/pitch) — lus par
# prisma/seed.ts (ensureDefaultPrompt) au db:reset. Sans ça, le seed plante avec
# ENOENT /app/back/prompts/system.md et fait remonter une erreur de db:reset.
COPY --chown=app:app back/prompts/ ./back/prompts/

# Artefacts session (taxonomy.json, groups-config, caches groupes) — seed offline + import.
COPY --chown=app:app data/input/sessions/ ./data/input/sessions/

# Libellés des cartes catalogue par code marketing (nomenclature VAS, #47), lus au
# provisioning des groupes. Aussi présent sous /data/input (rsync prod-refresh).
COPY --chown=app:app data/input/code_marketing_labels.csv ./data/input/

# CSV d'analyses VAS (exports DataLake versionnés — lus par data:import via
# COMEXPOSIUM_DATA_ANALYSES_DIR, défaut /app/docs/analyses). Copie de dossier :
# tout futur .csv/.sql ajouté dans docs/analyses/ est embarqué automatiquement.
COPY --chown=app:app docs/analyses/ ./docs/analyses/

WORKDIR /app/back
EXPOSE 3000
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
