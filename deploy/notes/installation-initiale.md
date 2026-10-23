# Installation initiale de la VM (référence, déjà réalisée)

Procédures **one-time** pour remonter la plateforme sur une VM vierge. La VM
`cxpm-vm-ai-dev` est déjà installée : ce document sert de référence en cas de
reconstruction. L'exploitation courante est décrite dans
[`deploy/README.md`](../README.md).

## 1. Prod : Docker + arborescence `/opt`

VM Ubuntu 24.04 :

```bash
# Docker Engine + plugin compose
sudo apt-get update -qq
sudo apt-get install -y -qq ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin

# User dans le groupe docker (effectif à la prochaine session SSH)
sudo usermod -aG docker "$USER"

# Arborescence /opt
sudo mkdir -p /opt/comexposium_vas/{data/input,data/input/images,deploy/config}
sudo chown -R "$USER":"$USER" /opt/comexposium_vas

# Clone perso (sert aux builds prod et à lancer la cli-admin)
git clone git@github.com:wearegraphite/comexposium_VAS.git ~/comexposium_vas
cd ~/comexposium_vas

# Env prod (gitignored), modèle = back/.env.example
cp back/.env.example back/.env.prod
nano back/.env.prod
```

À renseigner dans `back/.env.prod` : `POSTGRES_PASSWORD` et `BETTER_AUTH_SECRET`
(`openssl rand -base64 32`), `BETTER_AUTH_URL` et `FRONTEND_URL` sur
`https://vas.comexposium.com`, `MICROSOFT_*` (SSO + Power BI délégué),
`DATALAKE_SQL_*`, `PBI_GROUP_ID`, `PBI_REPORT_ID`. `deploy/check-env-security.sh`
refuse le déploiement si `BETTER_AUTH_SECRET` est faible ou si `MICROSOFT_TENANT_ID`
est absent ou générique.

Puis certificat TLS (section 2) et premier déploiement :

```bash
bash deploy/deploy.sh
```

`deploy.sh` enchaîne : build des images back/front/reco
(`build-for-deploy.sh`), contrôle du cert TLS, synchro de `docker-compose.yml`,
`config/nginx.conf` et `.env.prod` vers `/opt/comexposium_vas/deploy/`,
`docker compose up -d`, `prisma migrate deploy`. Son flag `--reset-data`
(`db:reset` + `data:import`) est **destructif**. Une fois la stack en place, tous
les déploiements suivants passent par la cli-admin.

Variables utiles de `deploy.sh` : `SSL_CN` (défaut `vas.comexposium.com`, cert
self-signed uniquement), `SSL_DAYS` (défaut 365), `PROD_DIR` (défaut
`/opt/comexposium_vas/deploy`).

## 2. Certificat TLS (Cloudflare Origin Certificate)

Les deux hostnames sont proxifiés par Cloudflare en SSL **Full (strict)** : la VM
doit présenter un certificat valide pour le hostname, d'où un Origin Certificate
signé par Cloudflare (15 ans).

1. Dashboard Cloudflare → zone `comexposium.com` → **SSL/TLS → Origin Server →
   Create Certificate**.
2. Hostnames `vas.comexposium.com, vas-staging.comexposium.com`, RSA 2048, PEM, 15 ans.
3. Copier les deux blocs (la **Private Key** n'est affichée qu'une fois).
4. Sur la VM :
   ```bash
   sudo mkdir -p /etc/ssl/comexposium_vas
   sudo nano /etc/ssl/comexposium_vas/fullchain.pem   # bloc Origin Certificate
   sudo nano /etc/ssl/comexposium_vas/privkey.pem     # bloc Private Key
   sudo chmod 644 /etc/ssl/comexposium_vas/fullchain.pem
   sudo chmod 600 /etc/ssl/comexposium_vas/privkey.pem
   ```
5. Côté Cloudflare : **Full (strict)** + **Always Use HTTPS**.
6. Redéployer pour recharger nginx.

Rotation : ré-émettre, écraser les deux fichiers, redémarrer nginx.

Si `/etc/ssl/comexposium_vas/` est vide au déploiement, un cert self-signed est
généré. Il est **refusé** par Cloudflare en Full (strict) : réservé à une VM de
démo sans Cloudflare devant.

## 3. Staging partagé

| Ressource | Valeur |
|---|---|
| Clone | `/srv/vas-staging/comexposium_vas` (owner `vas-staging`), branche `staging` |
| User / groupe | `vas-staging` (user système, pas de login interactif) |
| Service front + back | `vas-staging.service` (Vite :5273, Nest :3100) |
| Service reco | `vas-recommender-staging.service` (:8100, venv `/opt/vas_recommender`) |
| Postgres | natif v16 sur `127.0.0.1:5432`, base `comexposium_vas_staging`, user `vas_staging` |

### Postgres

```bash
sudo apt-get install -y postgresql
DBPASS=$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)
sudo -u postgres psql <<EOF
CREATE USER vas_staging WITH PASSWORD '$DBPASS';
CREATE DATABASE comexposium_vas_staging OWNER vas_staging;
GRANT ALL PRIVILEGES ON DATABASE comexposium_vas_staging TO vas_staging;
EOF
```

### User système et clone

```bash
sudo useradd --system --create-home --home-dir /srv/vas-staging --shell /bin/bash vas-staging
sudo -u vas-staging git clone -b staging \
  git@github.com:wearegraphite/comexposium_VAS.git /srv/vas-staging/comexposium_vas
sudo chmod 750 /srv/vas-staging /srv/vas-staging/comexposium_vas
```

Le clone authentifie en SSH avec la clé `/srv/vas-staging/.ssh/id_ed25519`,
déclarée en Deploy Key (lecture seule) sur le dépôt GitHub.

### Fichiers d'env

Les `.env` du clone système sont **écrasés à chaque déploiement** par la
cli-admin, depuis le clone perso de celui qui déploie :

- `back/.env.staging` → `/srv/.../back/.env`
- `vas_recommender/.env.staging` → `/srv/.../vas_recommender/.env`

C'est donc `back/.env.staging` du clone perso qu'on édite. Valeurs propres au
staging : `DATABASE_URL` vers `comexposium_vas_staging`, `PORT=3100`,
`BETTER_AUTH_URL` et `FRONTEND_URL` sur `https://vas-staging.comexposium.com`.
Liste complète : `back/.env.example`.

### Unit systemd `vas-staging.service`

HMR Vite en `wss://` via Cloudflare, port Vite fixé, proxy API vers le Nest
décalé :

```ini
[Unit]
Description=Comexposium VAS staging (système)
Documentation=https://vas-staging.comexposium.com/
After=network.target postgresql.service

[Service]
Type=simple
User=vas-staging
Group=vas-staging
WorkingDirectory=/srv/vas-staging/comexposium_vas
Environment=PATH=/usr/bin:/usr/local/bin
Environment=HOME=/srv/vas-staging
Environment=NODE_ENV=development
Environment=VITE_HOST=0.0.0.0
Environment=VITE_HMR_PROTOCOL=wss
Environment=VITE_HMR_CLIENT_PORT=443
Environment=VITE_PROXY_API=http://localhost:3100
Environment=VITE_PORT=5273
Environment=VITE_STRICT_PORT=true
ExecStart=/usr/bin/npm run dev
Restart=on-failure
RestartSec=5
KillMode=mixed
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now vas-staging.service
```

L'unit du moteur reco (`deploy/vas-recommender-staging.service`) et son venv sont
installés par `staging-refresh.sh` à chaque déploiement : rien à faire à la main.

### Donner l'accès au déploiement à un nouveau dev

```bash
sudo gpasswd -a <username> vas-staging   # re-login SSH ensuite
```

La cli-admin exige aussi `sudo` sans mot de passe. Pour un dev sans sudo complet,
ajouter `/etc/sudoers.d/vas-staging` (vérifier avec `sudo visudo -c`) :

```
%vas-staging ALL=(ALL) NOPASSWD: /srv/vas-staging/comexposium_vas/deploy/staging-refresh.sh
%vas-staging ALL=(root) NOPASSWD: /usr/bin/systemctl start vas-staging.service, \
                                  /usr/bin/systemctl stop vas-staging.service, \
                                  /usr/bin/systemctl restart vas-staging.service, \
                                  /usr/bin/systemctl status vas-staging.service, \
                                  /usr/bin/journalctl -u vas-staging.service
```

Attention : le preflight de la cli-admin teste `sudo -n true`, qui échoue avec ces
règles restreintes. En l'état, seul un sudo NOPASSWD complet permet de lancer la CLI.

## 4. Backup quotidien (cron)

`deploy/cron-db-backup.sh` fait chaque jour à 04:00 UTC un `pg_dump -Fc` de la
prod dans `/srv/vas-dumps` (même format que `admin → db → dump`). Le dump est écrit
en `.partial`, validé par `pg_restore --list`, puis publié ; les `.dump` de plus de
15 jours sont alors purgés. Log : `/srv/vas-dumps/cron-backup.log`.

Installation dans la crontab d'un compte membre de `docker` et `vas-staging` (pas
de root qui exécuterait un script modifiable par un user) :

```bash
( crontab -l 2>/dev/null; cat <<'CRON'
CRON_TZ=UTC
0 4 * * * /home/<user>/comexposium_vas/deploy/cron-db-backup.sh
CRON
) | crontab -
```
