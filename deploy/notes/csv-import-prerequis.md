# Pré-requis CSV avant `data:import` en prod

`data:import` (lancé par un déploiement `--reset`, par le webhook du moteur reco ou à
la main dans le conteneur back) lit les données depuis les montages du conteneur back
(`deploy/docker-compose.yml`). Les déploiements passent par la cli-admin
(`npm run admin` → `deploy`), jamais par `deploy.sh --reset-data`, qui détruit la base.

## Arborescence attendue côté `/opt/comexposium_vas/`

| Chemin host | Montage container | Contenu |
|---|---|---|
| `data/input/sessions/<slug>/` | (sous `/data/input`) | `taxonomy.json`, `groups-config.json`, `groups/*.json` |
| `data/input/sessions/<slug>/recommender/` | (sous `/data/input`) | `input_catalogue_vas.csv` (optionnel, stock) |
| `data/input/prediction_codemarketing.csv` | (sous `/data/input`) | mapping nom produit → code marketing (global) |
| `data/input/images/` | `/data/input/images` | Images produits + `image_map.csv` |
| volume nommé `reco_generated` (pas un dossier de l'hôte) | `/data/recommender` → `<slug>/generated/<id>/` | Sorties vas_recommender |

## Fichiers bloquants

| Fichier | Source | Bloquant ? |
|---|---|---|
| `data/recommender/<slug>/generated/<id>/interim/catalogue_vas_26.csv` | `vas_recommender` | **oui** — catalogue produits |
| `data/recommender/<slug>/generated/<id>/interim/exposants_cible.csv` | `vas_recommender` | **oui** — exposants (profil : pays, contacts, Calypso, nb éditions) |
| `data/recommender/<slug>/generated/<id>/processed/recommendations.csv` | `vas_recommender` | **oui** — reco + groupes |
| `data/input/images/image_map.csv` | versionné | **oui** — images produits |
| `data/input/sessions/<slug>/groups/*.json` | versionné / LLM | non — régénération via `data:provision-session` |
| `data/input/sessions/<slug>/taxonomy.json` | versionné | non — seed offline (`db:seed`) |
| `data/input/prediction_codemarketing.csv` | versionné | non côté import back ; **oui** pour le moteur reco (global) |
| `data/input/sessions/<slug>/recommender/input_catalogue_vas.csv` | versionné / manuel | non — enrichissement stock (optionnel) |

Sans génération reco récente, l'import **échoue**, sauf avec `data:import --with-bootstrap`
qui déclenche d'abord le moteur. L'option `--with-bootstrap` du wizard de déploiement
fait la même chose.

## Checklist avant un import

```bash
# 1. Vérifier les entrées fixes
SLUG=<slug-de-la-session>   # ex. silmo-paris-2026
ls -la /opt/comexposium_vas/data/input/sessions/$SLUG/recommender/
ls -la /opt/comexposium_vas/data/input/images/image_map.csv
ls -la /opt/comexposium_vas/data/input/sessions/$SLUG/groups/

# 2. Vérifier une génération reco récente (dans le volume, vu depuis le conteneur)
PROD=/opt/comexposium_vas/deploy
sudo docker compose --env-file $PROD/.env.prod -f $PROD/docker-compose.yml \
  exec back ls -lt /data/recommender/$SLUG/generated/ | head
```

`data/input/` et les images sont resynchronisés depuis le repo par `prod-refresh.sh`
à chaque déploiement : pas de `rsync` manuel à faire.
```

## Permissions host (bootstrap one-time)

Le container back tourne en user `app` (UID=100, GID=101). Pour écrire les
rapports d'audit et le cache groupes LLM :

```bash
sudo chgrp 101 /opt/comexposium_vas/data/import-reports/ /opt/comexposium_vas/data/input/sessions/
sudo chmod 775 /opt/comexposium_vas/data/import-reports/ /opt/comexposium_vas/data/input/sessions/
```

Les rapports d'import sont écrits dans `data/import-reports/` (plus dans `data/input/`).
