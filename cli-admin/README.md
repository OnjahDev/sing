# cli-admin

REPL d'administration en TUI (Ink). **C'est le seul point d'entrée pour déployer
staging et prod**, sauvegarder ou restaurer une base, produire la livraison client
et auditer les tâches Salesforce. On ne lance pas `deploy/*-refresh.sh` à la main :
la CLI fait le push de branche, la synchro des `.env`, l'appel du script sous `sudo`
et l'écriture du log.

## Lancement

Sur la VM `cxpm-vm-ai-dev`, depuis votre clone perso (ex. `~/comexposium_vas`) :

```bash
npm run admin
```

Prompt `cli-admin >`. Commandes :

| Commande | Alias | Effet |
| --- | --- | --- |
| `deploy` | | wizard de déploiement STAGING / PROD |
| `db` | `database` | wizard dump / restore Postgres (LOCAL, STAGING, PROD) |
| `deliver [ref]` | | archive de livraison client (`delivery/build-archive.sh`, défaut `HEAD`) |
| `dist-check [--full] [--keep] [tarball]` | `distcheck` | smoke-test du livrable en isolation (`delivery/dist-check.sh`) |
| `audit-sf` | `sf-audit`, `sf-report` | audit des batchs de synchro des tâches Salesforce |
| `help` | | rappel des commandes |
| `exit` | `quit`, `Ctrl+D` | quitte le REPL |

`Ctrl+C` dans un wizard l'interrompt et rend la main au REPL.

## `deploy`

Étapes :

1. **Environnement** : `STAGING` (vas-staging.comexposium.com, systemd) ou `PROD`
   (vas.comexposium.com, Docker compose, affiché en rouge).
2. **Merge optionnel** d'une branche source dans la branche cible (`staging` ou
   `main`). La liste propose `dev` en premier. La CLI vérifie le fast-forward
   (`git merge-base --is-ancestor origin/<cible> <source>`) ; sinon erreur
   « Pb de merge » et retour au REPL.
3. **Options** (espace pour cocher) :
   - `--reset` : drop de la base + migrations + seed + `data:import`.
     ⛔ **Ne jamais le cocher sur STAGING ni sur PROD** : les deux bases sont
     utilisées pour de vrai et toutes leurs données seraient perdues. Un déploiement
     normal se fait sans aucune option cochée.
   - `--with-bootstrap` : régénère une reco fraîche (datalake) avant l'import.
     Sinon, la dernière génération est réutilisée.
   - `--preserve-prompts`, `--preserve-attachments`, `--preserve-action-plans` :
     sauvegarde puis restauration de ces données autour du reset.

   Ces quatre options n'existent qu'avec `--reset` et se cochent toutes par défaut
   quand on active `--reset`.
4. **Récapitulatif** : `Entrée` lance, `Esc` annule.
5. **Run** : opérations git streamées puis `sudo <script> [flags]`, avec les
   15 dernières lignes à l'écran.

### Ce que fait le run STAGING

- Push `origin/<source> → origin/staging` (sans checkout local).
- Synchro du clone système `/srv/vas-staging/comexposium_vas` : fetch +
  `merge --ff-only`, puis copie de `back/.env.staging` et
  `vas_recommender/.env.staging` de votre clone perso vers les `.env` du clone système
  (étape sautée si le fichier source est absent).
- `sudo /srv/vas-staging/comexposium_vas/deploy/staging-refresh.sh [flags]`.

### Ce que fait le run PROD

- Push `origin/<source> → origin/main`.
- Dans votre clone perso : fetch, contrôle du working tree propre, mémorisation de la
  branche courante, `checkout main` + `merge --ff-only`.
- `sudo <clone-perso>/deploy/prod-refresh.sh --no-pull [flags]`. Le script et
  `back/.env.prod` sont lus dans votre clone perso.
- Retour automatique sur la branche initiale en fin de run, y compris en cas
  d'échec ou de `Ctrl+C`.

### Logs

Chaque run est écrit dans `<clone-perso>/deploy/logs/<env>-deploy-<UTC>[-reset].log`
(chemin affiché en haut de l'écran Run). Utile quand l'erreur est sortie de la fenêtre
des 15 lignes. Dossier gitignored, sans rotation.

Suivi des services après déploiement :

```bash
sudo journalctl -u vas-staging.service -f          # staging
sudo docker compose --env-file /opt/comexposium_vas/deploy/.env.prod \
  -f /opt/comexposium_vas/deploy/docker-compose.yml logs -f   # prod
```

## `db`

Dump ou restauration d'une base, format custom `pg_dump -Fc`, dans `/srv/vas-dumps`
(dossier partagé, groupe `vas-staging`). Nommage :
`db-dump-vascockpit-<UTC>[-tag]-<ENV>.dump`.

| Env | Base visée | Accès |
| --- | --- | --- |
| `LOCAL` | votre base de dev | `DATABASE_URL` de `~/comexposium_vas/back/.env` |
| `STAGING` | `comexposium_vas_staging` | `DATABASE_URL` de `back/.env.staging` du clone perso |
| `PROD` | conteneur `comexposium-vas-postgres` | `docker exec` |

- **restore** : remet la base à zéro puis `pg_restore`. Un dump de sécurité
  `pre-restore` est pris juste avant. En PROD, il faut retaper `PROD` pour confirmer.
- Le cron quotidien (`deploy/cron-db-backup.sh`) écrit dans le même dossier : ses
  dumps sont restaurables ici.
- Les `*.sql.gz` pris automatiquement par les scripts de refresh avant déploiement
  sont une autre lignée (voir [`deploy/README.md`](../deploy/README.md)).

## `deliver` et `dist-check`

Voir [`delivery/README.md`](../delivery/README.md).

## `audit-sf`

Liste les batchs de synchronisation des tâches Salesforce, puis le récap d'un batch
(créées / mises à jour / inchangées / ignorées) et le détail filtrable par action ou
exposant. LOCAL et STAGING passent par `back/scripts/sf-sync-report.ts` ; PROD
interroge la base via `docker exec … psql`.

## Pré-requis (vérifiés au démarrage)

- Lancement depuis un repo git (votre clone perso).
- Au moins un script de refresh présent :
  `/srv/vas-staging/comexposium_vas/deploy/staging-refresh.sh` ou
  `<clone-perso>/deploy/prod-refresh.sh`. La VM `cxpm-vm-ai-dev` a les deux.
- Votre user dans le groupe unix `vas-staging` (`id -nG`).
- `sudo` sans mot de passe (`sudo -n true` doit passer).

Un check raté affiche la raison et quitte (exit 1).

## Tests

```bash
npm run test -w cli-admin
```

Vitest sur les services (`git`, `exec`, `db`), les reducers des wizards et la
gestion de stdin du REPL. Les pages Ink ne sont pas testées. Sur un Mac, `db.test.ts`
échoue faute des `.env` de la VM : ce n'est pas une régression.

## Layout

```
cli-admin/
├── src/
│   ├── bin.ts              point d'entrée : preflight puis REPL
│   ├── repl.ts             lecture des commandes + dispatch
│   ├── preflight.ts        checks au démarrage
│   ├── commands/           deploy, db, deliver, distCheck, sfReport, help
│   ├── ui/                 apps Ink (App, DbApp, SfReportApp), pages/, components/
│   ├── state/              reducers + hooks des wizards (deploy, db, sf-report)
│   └── services/
│       ├── env.ts          constantes STAGING / PROD (script, branche, URL, logs)
│       ├── git.ts          branches, fast-forward, push refspec
│       ├── srvSync.ts      synchro du clone /srv (staging) + copie des .env
│       ├── prodSync.ts     synchro du clone perso (prod)
│       ├── db.ts           dump / restore par env
│       ├── sfReport.ts     lecture des batchs SF par env
│       ├── exec.ts         spawnAndStream (streaming ligne à ligne + SIGINT)
│       └── preflightChecks.ts
└── test/
```

Runtime `tsx`, pas de build pour l'usage. `npm run admin:build` sert au typecheck CI.
