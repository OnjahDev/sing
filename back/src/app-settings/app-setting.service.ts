import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { sessionPromptSettingKey } from './session-prompt-seed.service';
import { tierFromModel } from '../mistral/mistral-model.util';

export type LlmMode = 'MOCK' | 'LIVE';
export type LlmModelTier = 'SMALL' | 'MEDIUM' | 'LARGE';
export type AppPromptType =
  | 'SYSTEM'
  | 'USER_BRIEF1'
  | 'USER_BRIEF2'
  | 'USER_PITCH'
  | 'USER_MAIL';

export type AppSettingsSnapshot = {
  llmMode: LlmMode;
  activeSystemPromptId: string;
  activeUserBrief1PromptId: string;
  activeUserBrief2PromptId: string;
  activeUserPitchPromptId: string;
  activeUserMailPromptId: string;
  modelTier: LlmModelTier;
  /** null = température non définie (aucune température envoyée à l'API). */
  modelTemperature: number | null;
  searchTemperature: number;
};

/** Réglages LLM dynamiques modifiables d'un bloc depuis la popin admin. */
export type LlmModelSettings = {
  modelTier: LlmModelTier;
  modelTemperature: number | null;
  searchTemperature: number;
};

/**
 * Valeurs par défaut quand le réglage n'est pas encore en base.
 * Le palier de modèle est dérivé de `MISTRAL_MODEL` (l'env reste la source du
 * défaut tant qu'un admin n'a pas choisi de palier) ; `SMALL` est l'ultime repli
 * si l'env est vide ou pointe sur un modèle hors paliers connus.
 */
export const FALLBACK_MODEL_TIER: LlmModelTier = 'SMALL';
export const DEFAULT_MODEL_TEMPERATURE: number | null = null;
export const DEFAULT_SEARCH_TEMPERATURE = 0.2;

function defaultModelTierFromEnv(): LlmModelTier {
  return tierFromModel(process.env.MISTRAL_MODEL ?? '') ?? FALLBACK_MODEL_TIER;
}

/** Bornes acceptées par l'API Mistral pour les températures. */
export const TEMPERATURE_MIN = 0;
export const TEMPERATURE_MAX = 1.5;

export type ActivePromptIds = {
  systemPromptId: string;
  userBrief1PromptId: string;
  userBrief2PromptId: string;
  userPitchPromptId: string;
  userMailPromptId: string;
};

const SETTING_KEYS = {
  llmMode: 'llmMode',
  activeSystemPromptId: 'activeSystemPromptId',
  activeUserBrief1PromptId: 'activeUserBrief1PromptId',
  activeUserBrief2PromptId: 'activeUserBrief2PromptId',
  activeUserPitchPromptId: 'activeUserPitchPromptId',
  activeUserMailPromptId: 'activeUserMailPromptId',
  modelTier: 'modelTier',
  modelTemperature: 'modelTemperature',
  searchTemperature: 'searchTemperature',
} as const;

/** Sentinelle de stockage pour « température non définie » (clé présente, valeur vide). */
const UNSET_TEMPERATURE = '';

type SettingRow = { key: string; value: string };
type PromptRow = {
  id: string;
  type: AppPromptType;
  isDefault: boolean;
  sessionId: string;
};

type SettingDelegate = {
  findUnique: (args: { where: { key: string } }) => Promise<SettingRow | null>;
  upsert: (args: {
    where: { key: string };
    create: { key: string; value: string };
    update: { value: string };
  }) => Promise<SettingRow>;
};

type PromptDelegate = {
  findUnique: (args: { where: { id: string } }) => Promise<PromptRow | null>;
  findFirst: (args: {
    where: { type: AppPromptType; isDefault: boolean };
  }) => Promise<PromptRow | null>;
};

function isLlmMode(value: string): value is LlmMode {
  return value === 'MOCK' || value === 'LIVE';
}

function isLlmModelTier(value: string): value is LlmModelTier {
  return value === 'SMALL' || value === 'MEDIUM' || value === 'LARGE';
}

/**
 * Narrowing d'une valeur libre (ex. colonne String `ExpoSession.newsModelTier`)
 * vers le palier typé. Renvoie `undefined` si absente/invalide → laisse jouer le
 * défaut de l'appelant.
 */
export function coerceLlmModelTier(
  value: string | null | undefined,
): LlmModelTier | undefined {
  const trimmed = value?.trim();
  return trimmed && isLlmModelTier(trimmed) ? trimmed : undefined;
}

/** Valide une température dans les bornes Mistral, sinon lève une 400. */
function assertTemperature(value: number, label: string): number {
  if (
    !Number.isFinite(value) ||
    value < TEMPERATURE_MIN ||
    value > TEMPERATURE_MAX
  ) {
    throw new BadRequestException(
      `Température ${label} invalide : ${String(value)} (attendu entre ${TEMPERATURE_MIN} et ${TEMPERATURE_MAX}).`,
    );
  }
  return value;
}

function isPromptType(value: string): value is AppPromptType {
  return (
    value === 'SYSTEM' ||
    value === 'USER_BRIEF1' ||
    value === 'USER_BRIEF2' ||
    value === 'USER_PITCH' ||
    value === 'USER_MAIL'
  );
}

function settingKeyForActivePrompt(
  type: AppPromptType,
  sessionId: string,
): string {
  switch (type) {
    case 'SYSTEM':
      return sessionPromptSettingKey(sessionId, 'activeSystemPromptId');
    case 'USER_BRIEF1':
      return sessionPromptSettingKey(sessionId, 'activeUserBrief1PromptId');
    case 'USER_BRIEF2':
      return sessionPromptSettingKey(sessionId, 'activeUserBrief2PromptId');
    case 'USER_PITCH':
      return sessionPromptSettingKey(sessionId, 'activeUserPitchPromptId');
    case 'USER_MAIL':
      return sessionPromptSettingKey(sessionId, 'activeUserMailPromptId');
  }
}

function legacySettingKeyForActivePrompt(type: AppPromptType): string {
  switch (type) {
    case 'SYSTEM':
      return SETTING_KEYS.activeSystemPromptId;
    case 'USER_BRIEF1':
      return SETTING_KEYS.activeUserBrief1PromptId;
    case 'USER_BRIEF2':
      return SETTING_KEYS.activeUserBrief2PromptId;
    case 'USER_PITCH':
      return SETTING_KEYS.activeUserPitchPromptId;
    case 'USER_MAIL':
      return SETTING_KEYS.activeUserMailPromptId;
  }
}

@Injectable()
export class AppSettingService {
  constructor(private readonly prisma: PrismaService) {}

  private settings(): SettingDelegate {
    return (this.prisma as unknown as { setting: SettingDelegate }).setting;
  }

  private prompts(): PromptDelegate {
    return (this.prisma as unknown as { prompt: PromptDelegate }).prompt;
  }

  private async readSetting(key: string): Promise<string> {
    const row = await this.settings().findUnique({ where: { key } });
    if (!row) {
      throw new NotFoundException(
        `Réglage applicatif manquant : ${key}. Lancer le seed pour initialiser.`,
      );
    }
    return row.value;
  }

  private async writeSetting(key: string, value: string): Promise<void> {
    await this.settings().upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }

  /**
   * Lit un réglage qui peut ne pas encore être seedé (réglages LLM dynamiques
   * ajoutés après coup) : retourne `null` plutôt que de lever une 404, pour que
   * les getters retombent sur leur valeur par défaut.
   */
  private async readSettingOptional(key: string): Promise<string | null> {
    const row = await this.settings().findUnique({ where: { key } });
    return row?.value ?? null;
  }

  async getModelTier(): Promise<LlmModelTier> {
    const raw = await this.readSettingOptional(SETTING_KEYS.modelTier);
    return raw !== null && isLlmModelTier(raw)
      ? raw
      : defaultModelTierFromEnv();
  }

  async getModelTemperature(): Promise<number | null> {
    const raw = await this.readSettingOptional(SETTING_KEYS.modelTemperature);
    if (raw === null || raw.trim() === UNSET_TEMPERATURE) {
      return DEFAULT_MODEL_TEMPERATURE;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : DEFAULT_MODEL_TEMPERATURE;
  }

  async getSearchTemperature(): Promise<number> {
    const raw = await this.readSettingOptional(SETTING_KEYS.searchTemperature);
    if (raw === null) return DEFAULT_SEARCH_TEMPERATURE;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : DEFAULT_SEARCH_TEMPERATURE;
  }

  async getLlmModelSettings(): Promise<LlmModelSettings> {
    const [modelTier, modelTemperature, searchTemperature] = await Promise.all([
      this.getModelTier(),
      this.getModelTemperature(),
      this.getSearchTemperature(),
    ]);
    return { modelTier, modelTemperature, searchTemperature };
  }

  async setLlmModelSettings(input: LlmModelSettings): Promise<void> {
    if (!isLlmModelTier(input.modelTier)) {
      throw new BadRequestException(
        `Palier de modèle invalide : ${String(input.modelTier)}`,
      );
    }
    if (input.modelTemperature !== null) {
      assertTemperature(input.modelTemperature, 'modèle');
    }
    assertTemperature(input.searchTemperature, 'search');

    await Promise.all([
      this.writeSetting(SETTING_KEYS.modelTier, input.modelTier),
      this.writeSetting(
        SETTING_KEYS.modelTemperature,
        input.modelTemperature === null
          ? UNSET_TEMPERATURE
          : String(input.modelTemperature),
      ),
      this.writeSetting(
        SETTING_KEYS.searchTemperature,
        String(input.searchTemperature),
      ),
    ]);
  }

  async getLlmMode(): Promise<LlmMode> {
    const raw = await this.readSetting(SETTING_KEYS.llmMode);
    return isLlmMode(raw) ? raw : 'LIVE';
  }

  async setLlmMode(mode: LlmMode): Promise<void> {
    if (!isLlmMode(mode)) {
      throw new BadRequestException(`Mode LLM invalide : ${String(mode)}`);
    }
    await this.writeSetting(SETTING_KEYS.llmMode, mode);
  }

  async getActivePromptId(
    type: AppPromptType,
    sessionId: string,
  ): Promise<string> {
    if (!isPromptType(type)) {
      throw new BadRequestException(
        `Type de prompt invalide : ${String(type)}`,
      );
    }
    const trimmedSessionId = sessionId.trim();
    try {
      return await this.readSetting(
        settingKeyForActivePrompt(type, trimmedSessionId),
      );
    } catch {
      try {
        return await this.readSetting(legacySettingKeyForActivePrompt(type));
      } catch {
        throw new NotFoundException(
          `Réglage prompt actif manquant pour la session ${trimmedSessionId} (${type}). Lancer le seed.`,
        );
      }
    }
  }

  async getActivePromptIds(sessionId: string): Promise<ActivePromptIds> {
    const [
      systemPromptId,
      userBrief1PromptId,
      userBrief2PromptId,
      userPitchPromptId,
      userMailPromptId,
    ] = await Promise.all([
      this.getActivePromptId('SYSTEM', sessionId),
      this.getActivePromptId('USER_BRIEF1', sessionId),
      this.getActivePromptId('USER_BRIEF2', sessionId),
      this.getActivePromptId('USER_PITCH', sessionId),
      this.getActivePromptId('USER_MAIL', sessionId),
    ]);
    return {
      systemPromptId,
      userBrief1PromptId,
      userBrief2PromptId,
      userPitchPromptId,
      userMailPromptId,
    };
  }

  async setActivePrompt(
    type: AppPromptType,
    id: string,
    sessionId: string,
  ): Promise<void> {
    if (!isPromptType(type)) {
      throw new BadRequestException(
        `Type de prompt invalide : ${String(type)}`,
      );
    }
    const trimmedId = id.trim();
    const trimmedSessionId = sessionId.trim();
    const prompt = await this.prompts().findUnique({
      where: { id: trimmedId },
    });
    if (!prompt) {
      throw new NotFoundException(`Prompt introuvable : ${trimmedId}`);
    }
    if (prompt.type !== type) {
      throw new BadRequestException(
        `Le prompt ${trimmedId} est de type ${prompt.type}, attendu ${type}`,
      );
    }
    if (prompt.sessionId !== trimmedSessionId) {
      throw new BadRequestException(
        `Le prompt ${trimmedId} n'appartient pas à la session ${trimmedSessionId}`,
      );
    }
    await this.writeSetting(
      settingKeyForActivePrompt(type, trimmedSessionId),
      trimmedId,
    );
  }

  async getSnapshot(sessionId: string): Promise<AppSettingsSnapshot> {
    const trimmedSessionId = sessionId.trim();
    const [
      llmMode,
      activeSystemPromptId,
      activeUserBrief1PromptId,
      activeUserBrief2PromptId,
      activeUserPitchPromptId,
      activeUserMailPromptId,
      modelTier,
      modelTemperature,
      searchTemperature,
    ] = await Promise.all([
      this.getLlmMode(),
      this.getActivePromptId('SYSTEM', trimmedSessionId),
      this.getActivePromptId('USER_BRIEF1', trimmedSessionId),
      this.getActivePromptId('USER_BRIEF2', trimmedSessionId),
      this.getActivePromptId('USER_PITCH', trimmedSessionId),
      this.getActivePromptId('USER_MAIL', trimmedSessionId),
      this.getModelTier(),
      this.getModelTemperature(),
      this.getSearchTemperature(),
    ]);
    return {
      llmMode,
      activeSystemPromptId,
      activeUserBrief1PromptId,
      activeUserBrief2PromptId,
      activeUserPitchPromptId,
      activeUserMailPromptId,
      modelTier,
      modelTemperature,
      searchTemperature,
    };
  }
}
