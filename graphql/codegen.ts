import type { CodegenConfig } from "@graphql-codegen/cli";

/**
 * DateTime et JSON restent en `any` : le durcissement de ces scalaires (DateTime
 * en string ISO, JSON en type structuré) touche une quinzaine de sites d'appel
 * dans le front et mérite son propre chantier.
 */
const SCALARS = { DateTime: "any", JSON: "any" } as const;

const config: CodegenConfig = {
  schema: "./schema.graphql",
  generates: {
    "../back/src/generated/graphql.ts": {
      plugins: ["typescript", "typescript-resolvers"],
      config: {
        useIndexSignature: true,
        useTypeImports: true,
        scalars: SCALARS,
      },
    },
    "./src/generated/": {
      preset: "client",
      documents: ["./operations/**/*.graphql"],
      presetConfig: {
        fragmentMasking: false,
        useTypeImports: true,
      },
      config: {
        enumsAsTypes: true,
        scalars: SCALARS,
        // Défauts inversés en client-preset v6 : sans cela, __typename disparaît
        // des types et les champs nullables deviennent requis, ce qui rejette
        // les objets partiels que le front compose (cartes produit notamment).
        skipTypename: false,
        avoidOptionals: false,
      },
    },
    // Le client-preset ne génère plus que les types atteints par les opérations
    // (depuis la v6). Le front a besoin des types du schéma eux-mêmes pour typer
    // les typePolicies Apollo : on les produit dans une sortie dédiée.
    "./src/generated/schema-types.ts": {
      plugins: ["typescript"],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        scalars: SCALARS,
      },
    },
  },
};

export default config;
