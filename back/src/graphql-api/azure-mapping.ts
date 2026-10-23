/**
 * Libellés `Fidélité` tels qu’ils apparaissent dans `[dwh].[mvp_ai_vas_ventes]` (cf. notebook datascience).
 */
export type ExhibitorFidelityGraphql =
  | 'ULTRA_LOYAL'
  | 'NEW'
  | 'LOYAL_FORMER_EXHIBITOR'
  | 'CHURNED';

export function mapAzureFidelityToGraphql(
  raw: string | null | undefined,
): ExhibitorFidelityGraphql {
  if (raw == null || raw.trim() === '') {
    return 'NEW';
  }
  const s = raw.trim().toLowerCase();
  if (s.includes('ultra')) {
    return 'ULTRA_LOYAL';
  }
  if (s.includes('abandon')) {
    return 'CHURNED';
  }
  if (s.includes('fidèle') || s.includes('ancien')) {
    return 'LOYAL_FORMER_EXHIBITOR';
  }
  if (s.includes('nouveau')) {
    return 'NEW';
  }
  return 'NEW';
}

export type BudgetTierGraphql = 'LOW' | 'MEDIUM' | 'HIGH';

/** Slugs import CSV (`low_budg`) ou libellés SQL lake (`LOW`, `MEDIUM`, `HIGH`). */
export function mapSqlBudgetLabel(
  raw: string | null | undefined,
): BudgetTierGraphql {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'low' || s === 'low_budg') {
    return 'LOW';
  }
  if (s === 'medium' || s === 'medium_budg') {
    return 'MEDIUM';
  }
  if (s === 'high' || s === 'high_budg') {
    return 'HIGH';
  }
  const u = (raw ?? '').trim().toUpperCase();
  if (u === 'LOW' || u === 'MEDIUM' || u === 'HIGH') {
    return u;
  }
  return 'MEDIUM';
}

export function mapNtileToBudgetTier(
  tile: number | null | undefined,
): BudgetTierGraphql {
  if (tile == null || Number.isNaN(tile)) {
    return 'MEDIUM';
  }
  const t = Math.round(tile);
  if (t <= 1) {
    return 'LOW';
  }
  if (t === 2) {
    return 'MEDIUM';
  }
  return 'HIGH';
}
