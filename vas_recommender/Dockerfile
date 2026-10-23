# syntax=docker/dockerfile:1.7

# Image runtime du moteur de recommandation Comexposium VAS.
# Buildée depuis le root du repo : `docker build -f vas_recommender/Dockerfile -t comexposium_vas-reco:latest .`
#
# Layout dans le container :
#   /app                    code Python installé via pip
#   /data/input  (ro)       bind mount host: mapping prediction_codemarketing.csv (partagé avec back)
#   /data/recommender/<slug>/generated (rw)  volume nommé reco_generated : une génération par run
#                           (<id>/{raw,interim,processed}), partagé ro avec back pour l'ingestion

FROM python:3.12-slim AS runtime

WORKDIR /app

# ODBC Driver 18 Microsoft (DATALAKE_SQL_*) + curl conservé pour healthcheck compose.
# bookworm = base Debian 12 de python:3.12-slim.
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends \
        curl gnupg ca-certificates apt-transport-https \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc \
        | gpg --dearmor -o /usr/share/keyrings/microsoft.gpg \
    && echo "deb [arch=amd64,arm64 signed-by=/usr/share/keyrings/microsoft.gpg] https://packages.microsoft.com/debian/12/prod bookworm main" \
        > /etc/apt/sources.list.d/microsoft.list \
    && apt-get update -qq \
    && ACCEPT_EULA=Y apt-get install -y -qq --no-install-recommends \
        msodbcsql18 unixodbc \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Sources du package vas_recommender (depuis le contexte root du repo).
COPY vas_recommender/pyproject.toml vas_recommender/README.md ./
COPY vas_recommender/vas_recommender ./vas_recommender

RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir .

# User non-root + répertoire générations pré-créé et chown app : Docker préserve cet ownership
# lors de l'init du volume nommé reco_generated au premier mount (sinon volume root-only
# → le user app ne peut pas y écrire les générations).
RUN groupadd -r app && useradd -r -g app -d /app app \
    && mkdir -p /data/recommender/silmo-paris-2026/generated \
    && chown -R app:app /app /data
USER app

EXPOSE 8000
CMD ["vas_recommender", "serve", "--host", "0.0.0.0", "--port", "8000"]
