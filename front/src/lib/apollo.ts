import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client";
import type { ApolloCache } from "@apollo/client";
import { readStoredLocale } from "@/lib/app-locale-storage";
import type {
  ExhibitorConnection,
  ExhibitorScoredProductConnection,
  ProductCatalogAdminConnection,
  ProductConnection,
  SalespersonExhibitorScoreConnection,
} from "@comexposium_vas/graphql/schema-types";

const raw = import.meta.env.VITE_API_URL?.trim();
const base = raw ? raw.replace(/\/$/, "") : "";

/** Vide le cache des recommandations produit (tous exposants / recherches). */
export function invalidateExhibitorScoredProductsCache(cache: ApolloCache): void {
  cache.evict({ id: "ROOT_QUERY", fieldName: "exhibitorScoredProducts" });
  cache.evict({ id: "ROOT_QUERY", fieldName: "exhibitorScoredProductsAll" });
  cache.evict({ id: "ROOT_QUERY", fieldName: "exhibitorRecommendedItems" });
  cache.gc();
}

export const apolloClient = new ApolloClient({
  cache: new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          products: {
            keyArgs: ["search"],
            merge(
              existing: ProductConnection | undefined,
              incoming: ProductConnection | undefined,
              {
                args,
                variables,
              }: {
                args?: { after?: string | null } | null;
                variables?: { after?: string | null } | null;
              },
            ): ProductConnection | undefined {
              if (!incoming) {
                return existing ?? incoming;
              }
              const after = args?.after ?? variables?.after ?? null;
              const hasAfter = typeof after === "string" && after.length > 0;
              if (!hasAfter) {
                return incoming;
              }
              if (!existing) {
                return incoming;
              }
              return {
                ...incoming,
                edges: [...existing.edges, ...incoming.edges],
              };
            },
          },
          exhibitors: {
            keyArgs: ["search", "sort", "filter"],
            merge(
              existing: ExhibitorConnection | undefined,
              incoming: ExhibitorConnection | undefined,
              {
                args,
                variables,
              }: {
                args?: { after?: string | null } | null;
                variables?: { after?: string | null } | null;
              },
            ): ExhibitorConnection | undefined {
              if (!incoming) {
                return existing ?? incoming;
              }
              const after = args?.after ?? variables?.after ?? null;
              const hasAfter = typeof after === "string" && after.length > 0;
              if (!hasAfter) {
                return incoming;
              }
              if (!existing) {
                return incoming;
              }
              return {
                ...incoming,
                edges: [...existing.edges, ...incoming.edges],
              };
            },
          },
          salespersonExhibitors: {
            keyArgs: ["salespersonId", "search", "sort", "filter"],
            merge(
              existing: SalespersonExhibitorScoreConnection | undefined,
              incoming: SalespersonExhibitorScoreConnection | undefined,
              {
                args,
                variables,
              }: {
                args?: { after?: string | null } | null;
                variables?: { after?: string | null } | null;
              },
            ): SalespersonExhibitorScoreConnection | undefined {
              if (!incoming) {
                return existing ?? incoming;
              }
              const after = args?.after ?? variables?.after ?? null;
              const hasAfter = typeof after === "string" && after.length > 0;
              if (!hasAfter) {
                return incoming;
              }
              if (!existing) {
                return incoming;
              }
              return {
                ...incoming,
                maxScore: existing.maxScore ?? incoming.maxScore,
                edges: [...existing.edges, ...incoming.edges],
              };
            },
          },
          productCatalogAdmin: {
            keyArgs: ["search"],
            merge(
              existing: ProductCatalogAdminConnection | undefined,
              incoming: ProductCatalogAdminConnection | undefined,
              {
                args,
                variables,
              }: {
                args?: { after?: string | null } | null;
                variables?: { after?: string | null } | null;
              },
            ): ProductCatalogAdminConnection | undefined {
              if (!incoming) {
                return existing ?? incoming;
              }
              const after = args?.after ?? variables?.after ?? null;
              const hasAfter = typeof after === "string" && after.length > 0;
              if (!hasAfter) {
                return incoming;
              }
              if (!existing) {
                return incoming;
              }
              return {
                ...incoming,
                edges: [...existing.edges, ...incoming.edges],
              };
            },
          },
          exhibitorScoredProducts: {
            keyArgs: ["exhibitorId", "productScoreGenerationId", "search"],
            merge(
              existing: ExhibitorScoredProductConnection | undefined,
              incoming: ExhibitorScoredProductConnection | undefined,
              {
                args,
                variables,
              }: {
                args?: {
                  after?: string | null;
                  exhibitorId?: string;
                  search?: string | null;
                } | null;
                variables?: { after?: string | null } | null;
              },
            ): ExhibitorScoredProductConnection | undefined {
              if (!incoming) {
                return existing ?? incoming;
              }
              const after = args?.after ?? variables?.after ?? null;
              const hasAfter = typeof after === "string" && after.length > 0;
              if (!hasAfter) {
                return incoming;
              }
              if (!existing) {
                return incoming;
              }
              return {
                ...incoming,
                maxScore: existing.maxScore ?? incoming.maxScore,
                edges: [...existing.edges, ...incoming.edges],
              };
            },
          },
        },
      },
    },
  }),
  link: new HttpLink({
    uri: base ? `${base}/graphql` : "/graphql",
    credentials: "include",
    fetch(uri, options) {
      const locale = readStoredLocale();
      const acceptLanguage = locale === "en" ? "en-GB" : "fr-FR";
      const headers = new Headers(options?.headers);
      headers.set("Accept-Language", acceptLanguage);
      return fetch(uri, { ...options, headers });
    },
  }),
});
