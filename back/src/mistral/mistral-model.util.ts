import type { LlmModelTier } from '../app-settings/app-setting.service';

/** Mappe un palier de modèle (réglage admin) sur l'identifiant de modèle Mistral. */
const MODEL_BY_TIER: Record<LlmModelTier, string> = {
  SMALL: 'mistral-small-latest',
  MEDIUM: 'mistral-medium-latest',
  LARGE: 'mistral-large-latest',
};

export function modelForTier(tier: LlmModelTier): string {
  return MODEL_BY_TIER[tier];
}

/**
 * Mapping inverse : déduit le palier d'un identifiant de modèle Mistral
 * (ex. `MISTRAL_MODEL` de l'env). Retourne `null` si le modèle ne correspond
 * à aucun palier connu (modèle custom).
 */
export function tierFromModel(model: string): LlmModelTier | null {
  const normalized = model.toLowerCase();
  if (normalized.includes('large')) return 'LARGE';
  if (normalized.includes('medium')) return 'MEDIUM';
  if (normalized.includes('small')) return 'SMALL';
  return null;
}
