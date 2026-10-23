/** Pourcentage mock stable (ticket #8) — à remplacer par le pipeline analytique. */
export function mockScorePercent(exhibitorId: string, productId: string): number {
  let h = 2166136261;
  const s = `${exhibitorId}\0${productId}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 35 + (Math.abs(h) % 60);
}
