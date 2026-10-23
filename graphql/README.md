# graphql/

Schéma **GraphQL partagé** du monorepo et génération de code (codegen) pour le
back (NestJS) et le front (React).

## Source de vérité

**[`schema.graphql`](schema.graphql)** est l'unique source de vérité du contrat
d'API. On l'édite **à la main** ; tout le reste est généré. Ne **jamais** éditer
les fichiers sous `src/generated/` ni `back/src/generated/` (ils sont
régénérés).

## Contenu

| Élément | Rôle |
|---------|------|
| `schema.graphql` | Le schéma (types, queries, mutations). Édité à la main. |
| `operations/*.graphql` | Documents d'opérations (queries/mutations) consommés par le front, un fichier par domaine (`exhibitors`, `vas`, `sf-tasks`, `prompts`…). |
| `codegen.ts` | Config GraphQL Code Generator. |
| `src/generated/` | Client typé front (`client-preset` : `graphql.ts`, `gql.ts`, `index.ts`). **Généré.** |

## Génération

Depuis la racine du monorepo :

```bash
npm run codegen
```

`codegen.ts` produit deux sorties à partir de `schema.graphql` :

1. **`back/src/generated/graphql.ts`** — types + `typescript-resolvers` pour les
   resolvers NestJS.
2. **`graphql/src/generated/`** — preset `client` (typed-document-node) pour les
   requêtes front, à partir de `operations/**/*.graphql`.

## Workflow d'évolution du schéma

1. Modifier `schema.graphql` (et, pour une nouvelle requête front, le fichier
   `operations/<domaine>.graphql`).
2. `npm run codegen`.
3. Implémenter le resolver côté back / consommer le hook typé côté front.
