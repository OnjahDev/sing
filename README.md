# comexposium_vas

Plateforme VAS (Value Added Services) de Comexposium : aide à la vente des
services aux exposants, multi-salon (SILMO, RETROMOBILE, Wine Paris…).

| Dossier | Contenu |
|---|---|
| [`back/`](back/README.md) | API NestJS + GraphQL + Prisma, scripts d'import et Salesforce |
| [`front/`](front/README.md) | application React + Vite |
| [`graphql/`](graphql/README.md) | schéma GraphQL partagé et codegen |
| [`cli-admin/`](cli-admin/README.md) | REPL d'administration : **déploiements**, dumps, livraison |
| [`vas_recommender/`](vas_recommender/README.md) | moteur de recommandation Python (projet Poetry séparé) |
| [`data/`](data/README.md) | entrées versionnées, sorties du moteur (gitignored) |
| [`deploy/`](deploy/README.md) | stack prod Docker, scripts de refresh staging/prod |
| [`delivery/`](delivery/README.md) | production de l'archive de livraison client |
| [`tools/`](tools/) | outils ponctuels (ex. `code-marketing-matcher`) |
| [`knowledge/`](knowledge/README.md) | documentation transverse (métier, intégrations, exploitation) |
| `datascience/` | code de recherche d'origine du moteur, laissé intact |
| [`docs/`](docs/README.md) | analyses SQL, archives v1, échanges Klipso |

`back`, `front`, `graphql` et `cli-admin` sont des workspaces npm ; `vas_recommender`
n'en fait pas partie.

## Déployer

```bash
npm run admin      # sur la VM cxpm-vm-ai-dev, depuis votre clone perso
cli-admin > deploy
```

Toujours via la cli-admin, jamais en lançant les scripts de `deploy/` à la main.
Détails : [`cli-admin/README.md`](cli-admin/README.md) et
[`deploy/README.md`](deploy/README.md).

## Démarrer en local

Prérequis : Node.js **22+** ([`.nvmrc`](.nvmrc)), npm 10+, un PostgreSQL accessible.
Python 3.12 + Poetry 2 si on fait tourner le moteur reco.

```bash
npm install
cp back/.env.example back/.env     # DATABASE_URL, BETTER_AUTH_SECRET, SSO, datalake…
cp front/.env.example front/.env   # vide par défaut : Vite proxifie vers le back
npm run codegen
npm run db:migrate                 # prisma migrate dev
npm run db:seed
npm run dev                        # back :3000 + front :5173
```

## Commandes principales

| Commande | Rôle |
|---|---|
| `npm run dev` | back et front en parallèle (`dev:back`, `dev:front` séparément) |
| `npm run codegen` | types GraphQL back + front depuis `graphql/schema.graphql` |
| `npm run build` | codegen puis build back, front et cli-admin |
| `npm run lint` | lint back et front |
| `npm run db:migrate` / `db:seed` / `db:reset` | Prisma (local uniquement pour `migrate dev` et `reset`) |
| `npm run data:import` | import de la dernière génération du moteur reco |
| `npm run admin` | cli-admin (déploiements, dumps, livraison, audit Salesforce) |
| `npm run deliver` | archive de livraison client |

Les autres scripts d'exploitation (sessions, prompts, Salesforce…) sont listés dans
[`back/scripts/README.md`](back/scripts/README.md). Brancher un nouveau salon :
[`knowledge/ajout-nouvelle-session.md`](knowledge/ajout-nouvelle-session.md).

## Migrations Prisma

Le schéma (`back/prisma/schema.prisma`) fait foi. On crée les migrations en local
avec `npm run db:migrate` ; staging et prod n'appliquent que `prisma migrate deploy`,
lancé par les scripts de refresh. Une migration déjà appliquée ne se modifie plus.

## Où trouver la documentation

Chaque dossier qui contient de la doc a un `README.md` qui liste ses documents et
leurs sujets. Point d'entrée par besoin :

| Besoin | Document |
|---|---|
| **Déployer staging / prod** | [`cli-admin/README.md`](cli-admin/README.md), puis [`deploy/README.md`](deploy/README.md) |
| Reprendre ou exploiter la plateforme | [`knowledge/guide-passation-exploitation-vas.md`](knowledge/guide-passation-exploitation-vas.md) |
| Points de vigilance (secrets, LLM, Salesforce, TLS) | [`knowledge/note-vigilance-technique.md`](knowledge/note-vigilance-technique.md) |
| Ajouter un salon / une édition | [`knowledge/ajout-nouvelle-session.md`](knowledge/ajout-nouvelle-session.md) |
| Sauvegarder / restaurer une base | [`cli-admin/README.md`](cli-admin/README.md) (commande `db`) |
| Réinstaller la VM | [`deploy/notes/installation-initiale.md`](deploy/notes/installation-initiale.md) |
| Livrer le code au client | [`delivery/README.md`](delivery/README.md) |
| Modèle de données, sources externes | [`knowledge/data-layer-overview.md`](knowledge/data-layer-overview.md) |
| Données d'entrée, import, générations du moteur | [`data/README.md`](data/README.md), [`deploy/notes/csv-import-prerequis.md`](deploy/notes/csv-import-prerequis.md) |
| Moteur de recommandation | [`vas_recommender/README.md`](vas_recommender/README.md), [`vas_recommender/docs/`](vas_recommender/docs/README.md) |
| Scripts d'exploitation (import, Salesforce…) | [`back/scripts/README.md`](back/scripts/README.md) |
| Prompts LLM (briefs, pitch, mail) | [`back/prompts/README.md`](back/prompts/README.md), [`knowledge/prompts-kit.md`](knowledge/prompts-kit.md) |
| Tâches Salesforce | [`knowledge/salesforce-tasks-lifecycle.md`](knowledge/salesforce-tasks-lifecycle.md), [`knowledge/sf-task-owner-reassign.md`](knowledge/sf-task-owner-reassign.md) |
| Export panier Klipso | [`knowledge/klipso-export-panier-exploitation.md`](knowledge/klipso-export-panier-exploitation.md), [`docs/klipso/`](docs/klipso/README.md) |
| Veille web du Brief 2 | [`knowledge/brief2-news-pipeline.md`](knowledge/brief2-news-pipeline.md), [`knowledge/brief2-guide-pertinence-pm.md`](knowledge/brief2-guide-pertinence-pm.md) |
| Code marketing (classification VAS) | [`knowledge/marketing-code-predictions.md`](knowledge/marketing-code-predictions.md), [`tools/code-marketing-matcher/README.md`](tools/code-marketing-matcher/README.md) |
| API GraphQL | [`graphql/README.md`](graphql/README.md) |

Index complets : [`knowledge/`](knowledge/README.md) (doc transverse, y compris les
notes historiques) et [`docs/`](docs/README.md) (analyses, archives, échanges
Klipso).

## Liens

- Dépôt : [github.com/wearegraphite/comexposium_VAS](https://github.com/wearegraphite/comexposium_VAS)
- CI : [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (lint, build, audit)
