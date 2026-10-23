# delivery/ — production de l'archive de livraison

Outillage **interne** (non livré) pour produire l'archive de code transmise au
client : un snapshot prod-only, autoporteur, sans dépôt git ni outillage interne.

## Usage

```bash
# Depuis la racine du repo
npm run deliver                 # archive depuis HEAD
npm run deliver -- main         # archive depuis une ref précise
# ou via le REPL d'admin : commande `deliver`
```

La commande appelle [`build-archive.sh`](build-archive.sh). Sortie par défaut
dans `dist-delivery/` (gitignored) :

- `comexposium_vas-livraison-<AAAAMMJJ>.tar.gz`
- `…​.tar.gz.sha256`

La date est celle du **commit** de la ref (déterministe), pas l'horloge locale.

## Ce que fait le script

1. `git archive <ref>` → uniquement les fichiers **commités** (donc jamais de
   `node_modules`, `.env`, secret ou `.git`).
2. **Élagage** des artefacts internes : `.cursor/`, `.gitlab-ci.yml`,
   `cli-admin/`, `delivery/`, `knowledge/`, et les scripts/docs de déploiement
   spécifiques à notre infra (`staging-refresh.sh`, `prod-refresh.sh`,
   `vas-recommender-staging.service`, `deploy/notes/`, `deploy/README.md`).
3. **Overlay** : superposition du contenu de [`overlay/`](overlay/) sur l'arbre
   extrait — les docs et configs *de livraison* (prod-only) remplacent leurs
   équivalents internes.
4. **Garde-fou anti-secret** : échec si un `.env` (hors `.env.example`), `.key`,
   `.pem`, `pat` ou `.token` a survécu.
5. `tar.gz` + empreinte `sha256`.

## Vérifier le livrable : `dist-check`

```bash
npm run dist-check                 # dernière archive de dist-delivery/
npm run dist-check -- --full       # tour complet : datalake + reco + Salesforce en dry-run
# ou via le REPL d'admin : commande `dist-check`
```

[`dist-check.sh`](dist-check.sh) extrait l'archive dans `/tmp`, démarre la stack en
isolation complète de la prod (projet compose `vas-distcheck`, ports 18080/18443,
DB jetable), vérifie que l'app répond et que la base contient des données, puis
nettoie (`--keep` pour garder la stack). En mode `--full`, il reprend les
identifiants de `back/.env.prod`, force Salesforce en dry-run et ne monte jamais
les données de `/opt`.

## Docs livrées telles quelles

Hors overlay, les README de `back/`, `front/`, `graphql/`, `vas_recommender/` et
`data/` partent **tels quels** chez le client. Ils doivent rester neutres : pas de
VM, de cli-admin ni de procédure interne. Ces sujets vont dans `deploy/README.md`,
`cli-admin/` ou `knowledge/`, qui sont élagués.

## Maintenir l'overlay

`overlay/` reflète l'arborescence de l'archive finale. Fichiers actuels :

| Fichier overlay | Destination dans l'archive | Rôle |
|---|---|---|
| `README.md` | `README.md` | README racine (version livraison) |
| `LISEZMOI-LIVRAISON.md` | `LISEZMOI-LIVRAISON.md` | note d'accueil de la livraison |
| `docs/note-vigilance-technique.md` | `docs/…` | note de vigilance (nettoyée) |
| `deploy/README.md` | `deploy/README.md` | guide opérationnel prod neutre |
| `deploy/docker-compose.yml` | `deploy/…` | compose prod-only (sans montages internes) |
| `deploy/config/nginx.conf` | `deploy/config/…` | nginx prod-only (sans vhost staging) |
| `deploy/deploy.sh` | `deploy/deploy.sh` | déploiement in-place (sans `/opt`) |

Quand un fichier interne correspondant évolue (ex. `deploy/docker-compose.yml`
réel), penser à reporter le changement pertinent dans l'overlay.
