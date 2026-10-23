# Déploiement

> **Pour déployer staging ou prod : `npm run admin`, commande `deploy`.**
>
> ⛔ **Ne jamais cocher `--reset` sur staging ni sur prod.** Les deux bases sont
> utilisées pour de vrai : `--reset` vide la base et toutes les données saisies
> (paniers, plans d'action, prompts personnalisés, configuration des salons, suivi
> des tâches Salesforce…) sont perdues.
>
> Depuis votre clone perso sur la VM `cxpm-vm-ai-dev`. La cli-admin enchaîne le push
> de branche, la synchro des `.env`, l'appel du script de refresh sous `sudo` et le
> log. Les scripts de ce dossier ne se lancent pas à la main. Mode d'emploi :
> [`cli-admin/README.md`](../cli-admin/README.md).

| Env | URL | Branche | Stack |
|---|---|---|---|
| **prod** | `https://vas.comexposium.com/` | `main` | Docker compose dans `/opt/comexposium_vas/deploy` |
| **staging** | `https://vas-staging.comexposium.com/` | `staging` | services systemd, clone `/srv/vas-staging/comexposium_vas` |

Les deux passent par le nginx Docker de la prod, derrière Cloudflare (SSL Full
strict). Accès réservé au réseau Comexposium (VPN).

Installation d'une VM vierge (Docker, TLS, staging, cron) :
[`notes/installation-initiale.md`](notes/installation-initiale.md).

---

## Cycle de déploiement

```
dev ──► staging (vas-staging) ──► main (prod)
```

1. `npm run admin` → `deploy` → `STAGING`, merge de `dev` dans `staging`.
2. Recette sur vas-staging.
3. `npm run admin` → `deploy` → `PROD`, merge de `staging` (ou `dev`) dans `main`.

Les merges sont **fast-forward only** : la CLI pousse `origin/<source>` sur
`origin/<cible>` sans merge commit. Si `main` ou `staging` a divergé (merge commit
fait côté GitHub, commit direct), la CLI refuse avec « Pb de merge » et il faut
réaligner la branche à la main.

**Usage courant : aucune option cochée.** Le déploiement applique les migrations
(`prisma migrate deploy`) sans toucher aux données.

⛔ **`--reset` est interdit sur staging et sur prod.** Il détruit la base (drop +
seed + réimport) : tout ce qui a été saisi dans l'application est perdu, et les
options `--preserve-*` ne sauvent que trois types de données. Il ne sert qu'à
monter un environnement neuf, sans utilisateurs. Pour régénérer les
recommandations, utiliser le bouton du back-office ou le cron du moteur reco.

---

## Ce que font les scripts

La CLI appelle l'un de ces deux scripts. Les décrire ici sert au diagnostic quand
un déploiement échoue (log complet dans `<clone-perso>/deploy/logs/`).

### `staging-refresh.sh` (staging)

1. Pré-vol : root via sudo, clone `/srv` sur la branche `staging`.
2. Stop `vas-staging.service` et `vas-recommender-staging.service`.
3. `git fetch` + `merge --ff-only origin/staging` (en tant que `vas-staging`).
4. `npm ci`, `npm run codegen`, `prisma generate`.
5. Moteur reco : venv `/opt/vas_recommender` réinstallé, unit systemd copiée.
6. Sans `--reset` : `prisma migrate deploy`.
   Avec `--reset` : `db:reset`, éventuellement `vas_recommender run`
   (`--with-bootstrap`), puis `data:import`. Les `--preserve-*` sauvegardent puis
   restaurent prompts, pièces jointes et plans d'action dans `/srv/vas-staging/backups/`.
7. Start des deux services, attente des ports 5273 (Vite), 3100 (Nest), 8100 (reco).

Commandes git/npm/prisma exécutées en tant que `vas-staging` ; seuls les
`systemctl` tournent en root. Pas de build : le staging tourne en mode dev
(Vite + `nest --watch`).

### `prod-refresh.sh` (prod)

1. Pré-vol : sudo (pas de root direct), clone perso sur `main`, `back/.env.prod`
   présent.
2. Synchro de `data/input/` et des images produit du repo vers
   `/opt/comexposium_vas/data/input/`.
3. Build des images `comexposium_vas-{back,front,reco}:latest`.
4. Contrôle de `back/.env.prod` par `check-env-security.sh`, puis synchro de
   `docker-compose.yml`, `config/nginx.conf` et `.env.prod` (chmod 600) vers
   `/opt/comexposium_vas/deploy/`.
5. `pg_dump` de sécurité (voir plus bas).
6. Sans `--reset` : `prisma migrate deploy` dans un conteneur jetable, puis
   `docker compose up -d`. Avec `--reset` : `up -d` puis le même pipeline que
   staging (exports `--preserve-*`, `db:reset`, reco, `data:import`, réimports),
   dans les conteneurs.
7. Restart nginx.

Le script vit dans le clone perso de celui qui déploie, pas dans `/opt`. Pour
changer l'env prod : éditer `back/.env.prod` dans ce clone, puis redéployer.

---

## Sauvegardes et restauration

Trois sources de dumps :

| Source | Format | Emplacement | Restauration |
|---|---|---|---|
| `admin → db → dump` | `pg_dump -Fc` | `/srv/vas-dumps/*.dump` | `admin → db → restore` |
| cron quotidien 04:00 UTC (`cron-db-backup.sh`, rétention 15 jours) | `pg_dump -Fc` | `/srv/vas-dumps/*-cron-PROD.dump` | `admin → db → restore` |
| automatique avant chaque déploiement prod | SQL + gzip | `/opt/comexposium_vas/backups/pre-{deploy,reset}-<UTC>.sql.gz` | manuelle, ci-dessous |

`staging-refresh.sh` ne prend **pas** de dump avant déploiement : faire un
`admin → db → dump` STAGING avant toute opération risquée.

Restauration manuelle d'un `.sql.gz` prod :

```bash
gunzip < /opt/comexposium_vas/backups/<dump>.sql.gz \
  | sudo docker compose --env-file /opt/comexposium_vas/deploy/.env.prod \
      -f /opt/comexposium_vas/deploy/docker-compose.yml \
      exec -T postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

Les `.sql.gz` ne sont pas purgés automatiquement.

## Rollback

Pas de rollback automatique, ni du code ni des migrations Prisma.

- **Code** : faire un `git revert` sur `dev`, puis redéployer normalement via la
  CLI (le fast-forward est conservé).
- **Base** : si une migration a abîmé des données, restaurer un dump (tableau
  ci-dessus).

---

## Moteur de recommandation (`reco`)

| | Prod | Staging |
|---|---|---|
| Exécution | conteneur `reco` (`vas_recommender/Dockerfile`) | `vas-recommender-staging.service`, venv `/opt/vas_recommender` |
| URL vue du back | `http://reco:8000` | `http://127.0.0.1:8100` |
| Env | `back/.env.prod` | `vas_recommender/.env.staging` du clone perso |
| Générations | volume `reco_generated` → `/data/recommender/<slug>/generated/<id>/` | `/srv/.../data/recommender/<slug>/generated/<id>/` |

Le back déclenche le moteur (cron quotidien + bouton admin) et reçoit un webhook
de fin (`/api/internal/reco-jobs/callback`) qui lance l'import de la génération.
Variables côté back : `VAS_RECOMMENDER_URL`, `VAS_RECOMMENDER_CALLBACK_URL`.

---

## Stack prod : volumes et réseau

| Volume / montage | Source host | Cible conteneur |
|---|---|---|
| `postgres_data` | volume nommé | `/var/lib/postgresql/data` |
| `reco_generated` | volume nommé | `/data/recommender` (reco : rw, back : ro), un sous-dossier par session |
| `${HOST_DATA_INPUT_DIR}` | `/opt/comexposium_vas/data/input` | `/data/input` (back : rw, reco : ro) |
| `${HOST_ITEMS_IMAGE_DIR}` | `/opt/comexposium_vas/data/input/images` | `/data/input/images:ro` (back) |
| `${SSL_DIR}` | `/etc/ssl/comexposium_vas` | `/etc/ssl/comexposium_vas:ro` (nginx) |

Seul nginx publie des ports sur l'host (80 → redirection, 443). Postgres (5432),
back (3000), reco (8000) et front (80) ne sont joignables que sur le réseau
`app-network`. Le vhost staging joint le Vite de l'host via
`host.docker.internal:5273`.

Tous les services sont en `restart: unless-stopped` : ils remontent seuls au reboot.
Les services staging aussi (`WantedBy=multi-user.target`).

---

## Commandes utiles

### Prod

```bash
PROD=/opt/comexposium_vas/deploy
DC="sudo docker compose --env-file $PROD/.env.prod -f $PROD/docker-compose.yml"
$DC ps
$DC logs -f <service>
$DC exec back sh
$DC restart <service>
# Import ciblé dans le conteneur back
$DC exec back npm run data:import -- --catalog
```

Avant un `data:import` manuel en prod, lire l'env du conteneur
(`$DC exec back env | grep COMEXPOSIUM_`) : le dossier de génération par défaut est
celui d'une session précise ; il faut le surcharger (`COMEXPOSIUM_DATA_GENERATED_DIR`)
et viser la bonne session.

`$DC down -v` supprime aussi le volume `postgres_data` : ne pas l'utiliser.

Purge des images orphelines après plusieurs builds : `sudo docker image prune -f`.

### Staging

```bash
sudo systemctl status vas-staging vas-recommender-staging
sudo systemctl restart vas-staging            # sans pull ni install
sudo journalctl -u vas-staging -f
sudo journalctl -u vas-recommender-staging -f
```

---

## Fichiers du dossier

| Fichier | Rôle |
|---|---|
| `prod-refresh.sh` | déploiement prod (appelé par la cli-admin) |
| `staging-refresh.sh` | déploiement staging (appelé par la cli-admin) |
| `deploy.sh` | bootstrap de la stack prod, premier déploiement uniquement |
| `build-for-deploy.sh` | build des images Docker (appelé par les deux précédents) |
| `check-env-security.sh` | refuse un `.env` prod sans secret solide ou sans tenant Entra restreint |
| `cron-db-backup.sh` | dump quotidien de la prod |
| `docker-compose.yml`, `config/nginx.conf` | stack prod |
| `vas-recommender-staging.service` | unit systemd du moteur reco staging |
| `notes/` | installation initiale, pré-requis CSV de l'import |
