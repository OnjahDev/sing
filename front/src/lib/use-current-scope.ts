"use client";

import { useQuery } from "@apollo/client/react";
import { authClient } from "@/lib/auth-client";
import { type AppRole, MeDocument, type MeQuery } from "@comexposium_vas/graphql";

export type CurrentScope = {
  user: NonNullable<MeQuery["me"]>;
  role: AppRole | null;
  salespersonId: string | null;
};

export type UseCurrentScopeResult =
  | { state: "loading"; scope: null }
  | { state: "unauthenticated"; scope: null }
  | { state: "denied"; scope: null }
  | { state: "ready"; scope: CurrentScope };

/**
 * Whether the current user may perform the ADMIN-only actions.
 *
 * TEMPORARY (issue #26): MANAGER counts as ADMIN until Comexposium settles who adds
 * and configures a salon. Mirrors `requireRoleAdmin` on the backend; restore the
 * strict `role === "ADMIN"` check on both sides together.
 */
export function hasAdminRights(result: UseCurrentScopeResult): boolean {
  return (
    result.state === "ready" &&
    (result.scope.role === "ADMIN" || result.scope.role === "MANAGER")
  );
}

/**
 * Combine la session Better Auth (cookie httpOnly) avec la query GraphQL `me`
 * (rôle applicatif + commercial lié) pour produire le périmètre de l’utilisateur courant.
 */
export function useCurrentScope(): UseCurrentScopeResult {
  const { data: session, isPending } = authClient.useSession();
  const skip = isPending || !session;
  const { data, loading, error } = useQuery(MeDocument, { skip });

  if (isPending) {
    return { state: "loading", scope: null };
  }
  if (!session) {
    return { state: "unauthenticated", scope: null };
  }
  if (loading && !data?.me) {
    return { state: "loading", scope: null };
  }
  const me = data?.me;
  if (!me) {
    // Erreur réseau/serveur : on reste en chargement pour laisser un retry,
    // plutôt que d'afficher à tort « accès refusé ».
    if (error) {
      return { state: "loading", scope: null };
    }
    // Session Better Auth valide mais `me` est `null` : l'email n'est pas dans
    // la whitelist (aucun EmailRoleGrant) → accès refusé.
    return { state: "denied", scope: null };
  }
  return {
    state: "ready",
    scope: {
      user: me,
      role: me.role ?? null,
      salespersonId: me.salesperson?.id ?? null,
    },
  };
}
