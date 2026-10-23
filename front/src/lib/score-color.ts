/**
 * Couleur (classe Tailwind) du remplissage selon le ratio score / maxScore.
 * Logique partagée par la barre de score et la fiche scoring produit.
 */
export function scoreFillClassName(score: number, maxScore: number): string {
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return "bg-muted-foreground/35";
  }
  const r = score / maxScore;
  if (r >= 0.85) {
    return "bg-emerald-600";
  }
  if (r >= 0.65) {
    return "bg-emerald-400";
  }
  if (r >= 0.45) {
    return "bg-lime-500";
  }
  if (r >= 0.25) {
    return "bg-amber-500";
  }
  return "bg-red-500";
}
