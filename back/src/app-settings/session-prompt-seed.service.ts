import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PrismaClient, PromptType } from '@prisma/client';
import { getPromptsInputDir } from '../lib/data-paths';

const PROMPT_FILENAMES: Record<PromptType, string> = {
  SYSTEM: 'system.md',
  USER_BRIEF1: 'action-plan.user-brief1.md',
  USER_BRIEF2: 'action-plan.user-brief2.md',
  USER_PITCH: 'action-plan.user-pitch.md',
  USER_MAIL: 'action-plan.user-mail.md',
};

/**
 * Templates de seed embarqués dans `back/prompts` (fallback historique).
 */
const FALLBACK_PROMPT_PATHS: Record<PromptType, string> = {
  SYSTEM: resolve(__dirname, '../../prompts/system.md'),
  USER_BRIEF1: resolve(__dirname, '../../prompts/action-plan.user-brief1.md'),
  USER_BRIEF2: resolve(__dirname, '../../prompts/action-plan.user-brief2.md'),
  USER_PITCH: resolve(__dirname, '../../prompts/action-plan.user-pitch.md'),
  USER_MAIL: resolve(__dirname, '../../prompts/action-plan.user-mail.md'),
};

/**
 * Contenu d'initialisation d'un prompt par défaut.
 * Priorité au snapshot versionné `data/input/prompts/*.md` (dernières versions
 * Silmo) ; repli sur les templates embarqués `back/prompts/*.md` si absent.
 */
export function readDefaultPromptContent(type: PromptType): string {
  const fromInput = resolve(getPromptsInputDir(), PROMPT_FILENAMES[type]);
  if (existsSync(fromInput)) {
    return readFileSync(fromInput, 'utf8');
  }
  return readFileSync(FALLBACK_PROMPT_PATHS[type], 'utf8');
}

const PROMPT_META: Record<PromptType, { name: string; description: string }> = {
  SYSTEM: {
    name: 'Default system prompt',
    description:
      'Méta-prompt par défaut, seedé depuis data/input/prompts/system.md',
  },
  USER_BRIEF1: {
    name: 'Default user brief1 prompt',
    description:
      'Prompt utilisateur brief 1 par défaut, seedé depuis data/input/prompts/action-plan.user-brief1.md',
  },
  USER_BRIEF2: {
    name: 'Default user brief2 prompt',
    description:
      'Prompt utilisateur brief 2 par défaut, seedé depuis data/input/prompts/action-plan.user-brief2.md',
  },
  USER_PITCH: {
    name: 'Default user pitch prompt',
    description:
      'Prompt utilisateur pitch par défaut, seedé depuis data/input/prompts/action-plan.user-pitch.md',
  },
  USER_MAIL: {
    name: 'Default user mail prompt',
    description:
      'Prompt utilisateur mail de relance par défaut, seedé depuis data/input/prompts/action-plan.user-mail.md',
  },
};

export const SESSION_ACTIVE_PROMPT_SETTING_KEYS = {
  activeSystemPromptId: 'activeSystemPromptId',
  activeUserBrief1PromptId: 'activeUserBrief1PromptId',
  activeUserBrief2PromptId: 'activeUserBrief2PromptId',
  activeUserPitchPromptId: 'activeUserPitchPromptId',
  activeUserMailPromptId: 'activeUserMailPromptId',
} as const;

export function sessionPromptSettingKey(
  sessionId: string,
  baseKey: keyof typeof SESSION_ACTIVE_PROMPT_SETTING_KEYS,
): string {
  return `${sessionId.trim()}:${SESSION_ACTIVE_PROMPT_SETTING_KEYS[baseKey]}`;
}

export async function ensureSessionDefaultPrompts(
  prisma: PrismaClient,
  sessionId: string,
): Promise<Record<PromptType, string>> {
  const trimmedSessionId = sessionId.trim();
  const types = Object.keys(PROMPT_META) as PromptType[];
  const ids: Partial<Record<PromptType, string>> = {};

  for (const type of types) {
    const existing = await prisma.prompt.findFirst({
      where: { sessionId: trimmedSessionId, type, isDefault: true },
    });
    if (existing) {
      ids[type] = existing.id;
      continue;
    }
    const meta = PROMPT_META[type];
    const created = await prisma.prompt.create({
      data: {
        sessionId: trimmedSessionId,
        type,
        name: meta.name,
        description: meta.description,
        content: readDefaultPromptContent(type),
        isDefault: true,
      },
    });
    ids[type] = created.id;
  }

  return ids as Record<PromptType, string>;
}

export async function ensureSessionActivePromptSettings(
  prisma: PrismaClient,
  sessionId: string,
  promptIds: Record<PromptType, string>,
): Promise<void> {
  const entries: Array<
    [keyof typeof SESSION_ACTIVE_PROMPT_SETTING_KEYS, string]
  > = [
    ['activeSystemPromptId', promptIds.SYSTEM],
    ['activeUserBrief1PromptId', promptIds.USER_BRIEF1],
    ['activeUserBrief2PromptId', promptIds.USER_BRIEF2],
    ['activeUserPitchPromptId', promptIds.USER_PITCH],
    ['activeUserMailPromptId', promptIds.USER_MAIL],
  ];

  for (const [baseKey, promptId] of entries) {
    const key = sessionPromptSettingKey(sessionId, baseKey);
    const existing = await prisma.setting.findUnique({ where: { key } });
    if (existing) {
      continue;
    }
    await prisma.setting.create({ data: { key, value: promptId } });
  }
}

export async function seedPromptsForSession(
  prisma: PrismaClient,
  sessionId: string,
): Promise<void> {
  const promptIds = await ensureSessionDefaultPrompts(prisma, sessionId);
  await ensureSessionActivePromptSettings(prisma, sessionId, promptIds);
}
