import { type LlmModelTier } from "@comexposium_vas/graphql";

export const LLM_TEMPERATURE_MIN = 0;
export const LLM_TEMPERATURE_MAX = 1.5;
export const LLM_TEMPERATURE_STEP = 0.1;
/** Valeur proposée quand l'admin active une température modèle jusque-là non définie. */
export const DEFAULT_ENABLED_MODEL_TEMPERATURE = 0.7;

export const LLM_MODEL_TIERS: LlmModelTier[] = ["SMALL", "MEDIUM", "LARGE"];

/** Valeurs persistées (côté serveur) des réglages LLM. */
export type LlmSettingsValue = {
  modelTier: LlmModelTier;
  modelTemperature: number | null;
  searchTemperature: number;
};

/** État éditable local (le slider a toujours une valeur, même quand désactivé). */
export type LlmSettingsDraft = {
  tier: LlmModelTier;
  modelTempEnabled: boolean;
  modelTemp: number;
  searchTemp: number;
};

export function draftFromValue(value: LlmSettingsValue): LlmSettingsDraft {
  return {
    tier: value.modelTier,
    modelTempEnabled: value.modelTemperature !== null,
    modelTemp: value.modelTemperature ?? DEFAULT_ENABLED_MODEL_TEMPERATURE,
    searchTemp: value.searchTemperature,
  };
}

export function draftToVariables(draft: LlmSettingsDraft): {
  modelTier: LlmModelTier;
  modelTemperature: number | null;
  searchTemperature: number;
} {
  return {
    modelTier: draft.tier,
    modelTemperature: draft.modelTempEnabled ? draft.modelTemp : null,
    searchTemperature: draft.searchTemp,
  };
}

export function isDraftDirty(
  draft: LlmSettingsDraft,
  value: LlmSettingsValue,
): boolean {
  const next = draftToVariables(draft);
  return (
    next.modelTier !== value.modelTier ||
    next.modelTemperature !== value.modelTemperature ||
    next.searchTemperature !== value.searchTemperature
  );
}
