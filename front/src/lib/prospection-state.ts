/**
 * Prospection state helpers (catalogue comptes).
 *
 * The prospection state ("Etat de prospection" Salesforce) and the requested stand area
 * ("Surface demandée") come from the real GraphQL fields `prospectionState` /
 * `requestedSurfaceSqm` on `Exhibitor`. This module only owns the shared vocabulary
 * (ordered state list, inscrit/prospect split) and the Tout/Prospects/Inscrits filter
 * type that mirrors the server-side `ProspectScope`.
 *
 * Both source fields are nullable end-to-end: the state can be absent (lake/import not
 * yet wired) and "Surface demandée" is not always exposed by Salesforce — callers must
 * degrade gracefully (no badge / no "m² requested" when null).
 */
import type { ProspectionState } from "@comexposium_vas/graphql";

export type { ProspectionState };

/** Ordered list of states (badge palette / i18n keys mirror this). */
export const PROSPECTION_STATES: readonly ProspectionState[] = [
  "INSCRIT_ENREGISTRE",
  "NOT_CONTACTED",
  "CONTACTED_NO_RESPONSE",
  "CONTACTED_NO_DECISION",
  "INTEREST",
  "INTENTION",
  "OPTION",
  "WAITLIST",
];

/**
 * Registered ("inscrit") state: only "Inscrit enregistré". Every funnel state below it
 * is a prospect.
 */
export function isInscritState(state: ProspectionState): boolean {
  return state === "INSCRIT_ENREGISTRE";
}

export function isProspectState(state: ProspectionState): boolean {
  return !isInscritState(state);
}

/** Top-of-table filter over the prospect/inscrit split (mirrors GraphQL `ProspectScope`). */
export type ProspectFilter = "ALL" | "PROSPECTS" | "INSCRITS";

export const PROSPECT_FILTERS: readonly ProspectFilter[] = [
  "ALL",
  "PROSPECTS",
  "INSCRITS",
];

/** Stand area shown for an account: requested area for a prospect, ordered area otherwise. */
export type DisplayedStandSurface = {
  value: string | null;
  isRequested: boolean;
};

export function displayedStandSurface({
  prospectionState,
  requestedSurfaceSqm,
  surfaceStandNu,
}: {
  prospectionState?: ProspectionState | null;
  requestedSurfaceSqm?: string | null;
  surfaceStandNu?: string | null;
}): DisplayedStandSurface {
  if (prospectionState != null && isProspectState(prospectionState)) {
    return { value: requestedSurfaceSqm ?? null, isRequested: true };
  }
  return { value: surfaceStandNu ?? null, isRequested: false };
}
