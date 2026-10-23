import { extractSessionYear } from "@/lib/session-year";

export type SessionRevenuePoint = {
  session: string;
  vasRevenueHt: string;
  nonVasRevenueHt: string;
  standSurfaceSqm?: string | null;
};

/** Compare deux libellés de session (chronologique si année détectée). */
export function compareSessionsChronological(a: string, b: string): number {
  const ya = extractSessionYear(a);
  const yb = extractSessionYear(b);
  if (ya != null && yb != null && ya !== yb) {
    return ya - yb;
  }
  if (ya != null && yb == null) {
    return -1;
  }
  if (ya == null && yb != null) {
    return 1;
  }
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/** Trie les sessions pour l’axe X du graphe (chronologique si année détectée). */
export function sortSessionsForChart<T extends { session: string }>(
  points: T[],
): T[] {
  return [...points].sort((a, b) =>
    compareSessionsChronological(a.session, b.session),
  );
}
