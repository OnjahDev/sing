/** Palette partagée Business / Visibilité / Expérience / Package (objectifs + catégories catalogue). */

export const OBJECTIVE_TAG_STYLES: Record<string, string> = {
  business:
    "border-sky-500/35 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  visibilite:
    "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  experience:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  package:
    "border-lime-500/35 bg-lime-500/10 text-lime-900 dark:text-lime-300",
};

export const OBJECTIVE_FALLBACK_STYLE =
  "border-primary/30 bg-primary/10 text-primary";

export function normalizeTagKey(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function objectiveTagClassName(label: string): string {
  const key = normalizeTagKey(label);
  return OBJECTIVE_TAG_STYLES[key] ?? OBJECTIVE_FALLBACK_STYLE;
}

export function splitObjectiveTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}
