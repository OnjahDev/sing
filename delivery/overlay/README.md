# Comexposium VAS

Plateforme VAS (Value Added Services) — aide à la vente pour les commerciaux du
salon. Monorepo : **backend** NestJS (`back/`), **frontend** React + Vite
(`front/`), schéma GraphQL partagé (`graphql/`), moteur de recommandation Python
(`vas_recommender/`). La base PostgreSQL est containerisée avec la stack.

> **Pour installer / exploiter la plateforme en production, voir
> [`deploy/README.md`](deploy/README.md).** C'est le point d'entrée opérationnel
> (build des images Docker, configuration, déploiement, TLS, sauvegardes).
>
> Points de vigilance d'exploitation (secrets, intégrations, TLS, cadence des
> traitements) : [`docs/note-vigilance-technique.md`](docs/note-vigilance-technique.md).

## Contenu de l'archive

| Dossier | Rôle |
|---|---|
| `back/` | API NestJS + GraphQL + Prisma (migrations, scripts d'import) |
| `front/` | Application React + Vite |
| `graphql/` | Schéma GraphQL partagé (source de vérité du codegen) |
| `vas_recommender/` | Moteur de recommandation Python (service `reco`) |
| `data/` | CSV d'entrée fixes + analyses + seeds |
| `deploy/` | Docker Compose, nginx, scripts de build & déploiement |
| `docs/` | Note de points de vigilance technique |

## Prérequis (développement local)

- Node.js **22+** (voir [`.nvmrc`](.nvmrc)), npm 10+
- PostgreSQL (ou la stack Docker de `deploy/`)
- Python 3.12 + Poetry pour `vas_recommender/` (voir son README)

## Commandes principales (dev)

À la racine :

```bash
npm install
cp back/.env.example back/.env   # puis renseigner DATABASE_URL et les secrets
```

| Commande | Description |
|----------|-------------|
| `npm run codegen` | Génère les types GraphQL (back + front) depuis `graphql/schema.graphql` |
| `npm run build` | Codegen puis build back puis build front |
| `npm run dev` | Back (port 3000) et front (port 5173) en parallèle |
| `npm run data:import` | Import du catalogue, des exposants et des scores |

## Migrations Prisma

```bash
cd back && npx prisma migrate deploy   # applique les migrations existantes
```

## Documentation par composant

- [`deploy/README.md`](deploy/README.md) — **installation & exploitation prod**
- [`docs/note-vigilance-technique.md`](docs/note-vigilance-technique.md) — points de vigilance
- [`back/README.md`](back/README.md) · [`front/README.md`](front/README.md) ·
  [`graphql/README.md`](graphql/README.md) · [`vas_recommender/README.md`](vas_recommender/README.md) ·
  [`data/README.md`](data/README.md)
