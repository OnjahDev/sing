import type { AppPromptsQuery } from "@comexposium_vas/graphql";

export type PromptSlot =
  | "SYSTEM"
  | "USER_BRIEF1"
  | "USER_BRIEF2"
  | "USER_PITCH"
  | "USER_MAIL";

export type AppPromptNode = AppPromptsQuery["appPrompts"][number];

export type AppSettingsSnapshot = AppPromptsQuery["appSettings"];

export const PROMPT_SLOTS: PromptSlot[] = [
  "SYSTEM",
  "USER_BRIEF1",
  "USER_BRIEF2",
  "USER_PITCH",
  "USER_MAIL",
];

export const PROMPT_SLOT_PREFIX: Record<PromptSlot, string> = {
  SYSTEM: "system-prompt",
  USER_BRIEF1: "user-brief1-prompt",
  USER_BRIEF2: "user-brief2-prompt",
  USER_PITCH: "user-pitch-prompt",
  USER_MAIL: "user-mail-prompt",
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function buildVersionName(slot: PromptSlot, date: Date): string {
  const stamp = [
    date.getFullYear(),
    pad2(date.getMonth() + 1),
    pad2(date.getDate()),
    pad2(date.getHours()),
    pad2(date.getMinutes()),
  ].join("-");
  return `${PROMPT_SLOT_PREFIX[slot]}-${stamp}`;
}

export function isVersionOfSlot(
  prompt: AppPromptNode,
  slot: PromptSlot,
): boolean {
  if (prompt.type !== slot) return false;
  if (prompt.isDefault) return true;
  return prompt.name.startsWith(`${PROMPT_SLOT_PREFIX[slot]}-`);
}

const VERSION_NAME_STAMP =
  /^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/;

/** Ex. `user-pitch-prompt-2026-05-29-18-49` → date locale de création. */
export function parseVersionNameDate(
  name: string,
  slot: PromptSlot,
): Date | null {
  const prefix = `${PROMPT_SLOT_PREFIX[slot]}-`;
  if (!name.startsWith(prefix)) {
    return null;
  }
  const match = VERSION_NAME_STAMP.exec(name.slice(prefix.length));
  if (!match) {
    return null;
  }
  const [, year, month, day, hour, minute] = match;
  return new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
}

export function getPromptVersionDate(prompt: AppPromptNode): Date {
  return (
    parseVersionNameDate(prompt.name, prompt.type as PromptSlot) ??
    parsePromptDate(prompt.createdAt)
  );
}

/** Clé de tri : date encodée dans le nom, sinon createdAt ; le seed default passe en dernier. */
function getPromptVersionSortTime(prompt: AppPromptNode): number {
  const fromName = parseVersionNameDate(prompt.name, prompt.type as PromptSlot);
  if (fromName) {
    return fromName.getTime();
  }
  if (prompt.isDefault) {
    return Number.NEGATIVE_INFINITY;
  }
  return parsePromptDate(prompt.createdAt).getTime();
}

export function listVersionsForSlot(
  prompts: AppPromptNode[],
  slot: PromptSlot,
): AppPromptNode[] {
  return prompts
    .filter((prompt) => isVersionOfSlot(prompt, slot))
    .sort(
      (a, b) =>
        getPromptVersionSortTime(b) - getPromptVersionSortTime(a) ||
        b.name.localeCompare(a.name),
    );
}

export function getActiveIdForSlot(
  settings: AppSettingsSnapshot,
  slot: PromptSlot,
): string {
  switch (slot) {
    case "SYSTEM":
      return settings.activeSystemPromptId;
    case "USER_BRIEF1":
      return settings.activeUserBrief1PromptId;
    case "USER_BRIEF2":
      return settings.activeUserBrief2PromptId;
    case "USER_PITCH":
      return settings.activeUserPitchPromptId;
    case "USER_MAIL":
      return settings.activeUserMailPromptId;
  }
}

export function findActiveVersionForSlot(
  prompts: AppPromptNode[],
  settings: AppSettingsSnapshot,
  slot: PromptSlot,
): AppPromptNode | undefined {
  const versions = listVersionsForSlot(prompts, slot);
  const activeId = getActiveIdForSlot(settings, slot);
  return (
    versions.find((version) => version.id === activeId) ?? versions[0]
  );
}

export function parsePromptDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatVersionLabel(date: Date, locale = "fr-FR"): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatVersionShortDate(date: Date, locale = "fr-FR"): string {
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
