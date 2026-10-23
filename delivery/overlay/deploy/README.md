# Déploiement de la plateforme VAS (production)

Guide d'installation et d'exploitation de la plateforme **Comexposium VAS** à
partir de ce snapshot de code. La stack est containerisée (Docker Compose) et
se construit **localement sur la machine cible** : aucune image pré-construite
ni registre externe n'est requis.

> Ce guide est autoporteur. Le détail des variables d'environnement vit dans
> `back/.env.example` ; les points de vigilance d'exploitation (secrets, TLS,
> intégrations, cadence des traitements) dans `docs/note-vigilance-technique.md`.

---

## 1. Architecture

Cinq services Docker, orchestrés par `deploy/docker-compose.yml` :

| Service | Image | Rôle |
|---|---|---|
| `postgres` | `postgres:16-alpine` | Base de données (volume `postgres_data`) |
| `back` | `comexposium_vas-back` | API NestJS + GraphQL (port interne 3000) |
| `front` | `comexposium_vas-front` | Front React servi par nginx (port interne 80) |
| `reco` | `comexposium_vas-reco` | Moteur de recommandation Python (port interne 8000) |
| `nginx` | `nginx:alpine` | Reverse-proxy TLS public (ports 80/443) |

Seul `nginx` expose des ports sur l'hôte (`80`, `443`). Les autres services
communiquent sur le réseau Docker interne `app-network`. Le back appelle le
moteur reco sur `http://reco:8000` ; le callback des jobs retombe sur
`http://back:3000/api/internal/reco-jobs/callback`.

---

## 2. Prérequis machine

- Linux x86_64 (testé sur Ubuntu 24.04).
- **Docker Engine + plugin Compose v2** (`docker compose version`).
- Ports **TCP 80 et 443** ouverts en entrée.
- Dimensionnement : voir `docs/note-vigilance-technique.md § 5` (laisser tourner
  ~1 mois en observation avant toute optimisation).

Installation de Docker (Ubuntu) :

```bash
sudo apt-get update -qq
sudo apt-get install -y -qq ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"   # effectif à la prochaine session
```

---

## 3. Configuration (`deploy/.env.prod`)

Toute la configuration d'exécution tient dans **un seul fichier**,
`deploy/.env.prod`, consommé par les services `back` et `reco` et par
l'interpolation du compose. Il **n'est pas** dans l'archive (secrets) : à créer
à partir du template.

```bash
cd deploy
cp ../back/.env.example .env.prod
chmod 600 .env.prod
$EDITOR .env.prod
```

Variables **indispensables** à renseigner (liste exhaustive et commentée dans
`back/.env.example`) :

| Variable | Rôle |
|---|---|
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Base Postgres (interpolés par le compose) |
| `BETTER_AUTH_SECRET` | Secret de session — `openssl rand -base64 32`, **fort et stable** |
| `BETTER_AUTH_URL` / `FRONTEND_URL` | URL publique de la plateforme (ex. `https://vas.comexposium.com`) |
| `MISTRAL_API_KEY` | API LLM (briefs d'aide à la vente) |
| `TAVILY_API_KEY` | API de recherche d'actualités — Brief 2 (pipeline news). Sans elle, la génération du Brief 2 échoue (« TAVILY_API_KEY manquante »). Clé sur https://app.tavily.com |
| `SF_*` | Connexion Salesforce (JWT Bearer — cf. note de vigilance § 3) |
| `MICROSOFT_*` | SSO Microsoft Entra + Power BI |
| `DATALAKE_SQL_*` | Accès au datalake Azure SQL |
| `COMEXPOSIUM_CURRENT_SESSION` / `COMEXPOSIUM_PREVIOUS_SESSION` | Salon courant / précédent |
| `VAS_RECOMMENDER_URL` | `http://reco:8000` (DNS interne Docker) |
| `VAS_RECOMMENDER_CALLBACK_URL` | `http://back:3000/api/internal/reco-jobs/callback` |

> `DATABASE_URL` côté back est **dérivée automatiquement** dans le compose à
> partir des `POSTGRES_*` (`postgresql://USER:PASSWORD@postgres:5432/DB`) — pas
> besoin de la définir à la main.

Variables d'infrastructure optionnelles (défauts raisonnables, surchargeables
dans `.env.prod`) : `HOST_DATA_INPUT_DIR` (défaut `../data/input`),
`HOST_ITEMS_IMAGE_DIR` (`../data/input/images`), `SSL_DIR`
(`/etc/ssl/comexposium_vas`), `NGINX_HTTP_PORT` (`80`), `NGINX_HTTPS_PORT` (`443`).

---

## 4. Données d'entrée (CSV)

Les CSV d'import sont lus depuis le dossier monté sur `/data/input` dans le
container (par défaut `data/input/` de l'archive — surchargeable via
`HOST_DATA_INPUT_DIR`). Les CSV d'entrée *fixes* (catalogue SILMO, exposants,
profils, prédictions code marketing, seeds de groupes) sont **fournis dans
l'archive**. Les CSV **recommandations / priorisation** sont en revanche
**produits par le moteur `reco`** (pas versionnés) et injectés à l'import.

Fichiers attendus pour un import complet (`--reset-data`, mode generated-only) :

| Chemin | Source | Bloquant si absent ? |
|---|---|---|
| `data/recommender/<slug>/generated/<id>/interim/catalogue_vas_26.csv` | vas_recommender | oui |
| `data/recommender/<slug>/generated/<id>/interim/exposants_cible.csv` | vas_recommender | oui |
| `data/recommender/<slug>/generated/<id>/processed/recommendations.csv` | vas_recommender | oui |
| `data/input/images/image_map.csv` | versionné | oui |
| `data/input/sessions/<slug>/groups/*.json` | versionné / LLM | non (cache-miss → LLM) |
| `data/input/prediction_codemarketing.csv` | versionné | oui pour le moteur reco (global) |

Permissions (container back UID 100 / GID 101 — rapports import + cache groupes LLM) :

```bash
sudo chgrp 101 data/input/sessions data/import-reports && sudo chmod 775 data/input/sessions data/import-reports
```

---

## 5. Premier déploiement

Depuis la racine de l'archive extraite :

```bash
# Build + cert + up + migrations + import initial (⚠ --reset-data efface tout)
bash deploy/deploy.sh --reset-data
```

`deploy/deploy.sh` enchaîne : pré-vol → build des 3 images → cert TLS (self-signed
de secours si absent) → `docker compose up -d` → migrations. Avec `--reset-data`,
il ajoute `db:reset` + `data:import` dans le container back.

Étapes équivalentes **à la main**, si l'on préfère piloter le compose
directement (toutes les commandes depuis `deploy/`) :

```bash
cd deploy
bash build-for-deploy.sh                                   # 1. build des images
docker compose --env-file .env.prod up -d                  # 2. démarrage
docker compose --env-file .env.prod exec back npx prisma migrate deploy   # 3. migrations
# Premier remplissage de la base (DESTRUCTIF) :
docker compose --env-file .env.prod exec back npm run db:reset
docker compose --env-file .env.prod exec back npm run data:import
```

L'application est ensuite accessible sur `https://<hostname>/`.

---

## 6. Mises à jour (nouveau snapshot de code)

Une livraison ultérieure = une nouvelle archive. Pour la déployer sans perdre
les données :

```bash
# 1. Extraire le nouveau snapshot, y reporter deploy/.env.prod et les CSV à jour.
# 2. Rejouer (NON destructif : migrate deploy conserve les données) :
bash deploy/deploy.sh
```

`docker compose up -d` recrée uniquement les containers dont l'image a changé.
Purge des images orphelines : `docker image prune -f`.

---

## 7. Sauvegardes & restauration

**Avant toute opération destructive** (`--reset-data`, migration lourde), prendre
un dump :

```bash
cd deploy
docker compose --env-file .env.prod exec -T postgres \
  pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > backup-$(date -u +%Y%m%d%H%M%S).sql.gz
```

Restauration :

```bash
gunzip < backup-<ts>.sql.gz | docker compose --env-file .env.prod exec -T postgres \
  psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

Planifier une sauvegarde régulière (cron) et une rétention selon la politique de
l'exploitant. Il n'y a pas de rotation automatique fournie.

---

## 8. TLS

`nginx` sert le HTTPS sur `:443` avec le cert présent dans `SSL_DIR`
(`/etc/ssl/comexposium_vas/{fullchain,privkey}.pem`). Deux cas :

- **Derrière Cloudflare (déploiement de référence)** : installer un *Cloudflare
  Origin Certificate* (validité 15 ans), mode SSL **Full (strict)**. Coller
  `fullchain.pem` et `privkey.pem` dans `SSL_DIR` (chmod 644 / 600).
- **Sans Cloudflare** : utiliser un certificat reconnu publiquement
  (Let's Encrypt ou équivalent) pour le hostname public, déposé aux mêmes chemins.

Si `SSL_DIR` est vide au lancement de `deploy.sh`, un cert **self-signed** de
secours est généré (preview/debug uniquement — non accepté par les navigateurs).
Ajuster `server_name` dans `deploy/config/nginx.conf` au hostname public servi.

---

## 9. Commandes utiles

```bash
cd deploy
docker compose --env-file .env.prod ps
docker compose --env-file .env.prod logs -f <service>
docker compose --env-file .env.prod exec back sh
docker compose --env-file .env.prod restart <service>
docker compose --env-file .env.prod down            # arrêt (conserve les volumes)
docker compose --env-file .env.prod down -v         # ⚠ supprime aussi postgres_data
```

Import ciblé (sans reset) :

```bash
docker compose --env-file .env.prod exec back npm run data:import -- --catalog
```

---

## 10. Volumes & réseau

| Volume / Montage | Source hôte | Cible container |
|---|---|---|
| `postgres_data` | volume Docker nommé | `/var/lib/postgresql/data` |
| `reco_generated` | volume Docker nommé | `/data/recommender/silmo-paris-2026/generated` (reco: rw, back: ro) |
| `HOST_DATA_INPUT_DIR` | `data/input` | `/data/input` (back: rw, reco: ro) |
| `HOST_ITEMS_IMAGE_DIR` | `data/input/images` | `/data/input/images:ro` (back) |
| `SSL_DIR` | `/etc/ssl/comexposium_vas` | `/etc/ssl/comexposium_vas:ro` (nginx) |

`restart: unless-stopped` sur tous les services : la stack remonte automatiquement
au reboot de la machine. Healthchecks sur `postgres`/`back`/`front`/`reco`, avec
`depends_on: service_healthy` pour garantir l'ordre de démarrage.
