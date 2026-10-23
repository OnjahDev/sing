# front/

Application web de la plateforme VAS : React + TypeScript + Vite, Apollo Client
(GraphQL), composants shadcn/ui, i18n FR/EN (i18next).

## Lancer

Depuis la racine du monorepo, back démarré :

```bash
cp front/.env.example front/.env   # laisser VITE_API_URL vide en local
npm run codegen                    # hooks/types GraphQL typés (graphql/src/generated)
npm run dev:front                  # http://localhost:5173
```

En local, Vite proxifie `/api`, `/graphql` et `/static` vers le back
(`http://localhost:3000` par défaut).

## Variables

| Variable | Rôle |
|---|---|
| `VITE_API_URL` | URL absolue du back. Vide = même origine (proxy Vite ou nginx) |
| `VITE_PROXY_API` | cible du proxy Vite (défaut `http://localhost:3000`) |
| `VITE_PORT`, `VITE_STRICT_PORT` | port du serveur Vite (défaut 5173, non strict) |
| `VITE_HOST`, `VITE_HMR_PROTOCOL`, `VITE_HMR_CLIENT_PORT` | serveur Vite derrière un reverse-proxy (HMR en `wss` sur 443) |

Seule `VITE_API_URL` est lue par le code applicatif ; les autres configurent le
serveur Vite (`vite.config.ts`).

## Écrans

| Route | Écran | Accès |
|---|---|---|
| `/login` | connexion (SSO Microsoft) | public |
| `/exhibitors`, `/exhibitors/:id` | exposants, fiche, plans d'action (briefs, pitch) | tous |
| `/vas`, `/vas/:productId` | catalogue VAS | tous |
| `/sales-representatives` | commerciaux et objectifs | manager |
| `/admin` | prompts, réglages LLM, catalogue, objectifs | manager |
| `/manage-sessions` | ajout et configuration des salons | manager |

Le salon actif est choisi dans la barre latérale et mémorisé côté navigateur
(`lib/active-session-store.ts`).

## Organisation de `src/`

| Dossier | Contenu |
|---|---|
| `pages/` | un composant par écran |
| `components/` | composants par domaine (`exhibitors/`, `vas/`, `admin/`, `sessions/`…) ; `ui/` = shadcn |
| `lib/` | client Apollo, auth, formatage, logique pure testée |
| `hooks/` | hooks React partagés |
| `routes/` | garde-fous de routes (authentification, rôle manager) |
| `locales/`, `i18n/` | traductions FR / EN |

Les requêtes GraphQL se déclarent dans `graphql/operations/*.graphql`, pas dans le
front (voir [`graphql/README.md`](../graphql/README.md)).

## Commandes

```bash
npm run build -w front   # tsc + vite build
npm run test -w front    # Vitest
npm run lint -w front
```

En prod, le build est servi par nginx dans l'image `front` (`Dockerfile`,
`nginx.conf`).
