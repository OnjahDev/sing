import { z } from 'zod';

function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

/** Normalise brief1/brief2 : le LLM renvoie parfois un tableau d'actus structurées. */
export function normalizeBriefTextField(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => formatBriefBlock(item))
      .filter((block) => block.length > 0)
      .join('\n\n');
  }

  if (value && typeof value === 'object') {
    return formatBriefBlock(value);
  }

  return '';
}

function formatBriefBlock(item: unknown): string {
  if (typeof item === 'string') {
    return item.trim();
  }
  if (!item || typeof item !== 'object') {
    return '';
  }

  const obj = item as Record<string, unknown>;
  const lines: string[] = [];

  const source = pickString(obj, ['source', 'media', 'Source']);
  const date = pickString(obj, ['date', 'monthYear', 'moisAnnee', 'month']);
  const header = [source, date].filter(Boolean).join(' · ');
  if (header) {
    lines.push(header);
  }

  const title = pickString(obj, ['title', 'titre', 'headline']);
  if (title) {
    lines.push(title);
  }

  const summary = pickString(obj, [
    'summary',
    'resume',
    'résumé',
    'content',
    'text',
    'body',
  ]);
  if (summary) {
    lines.push(summary);
  }

  const url = pickString(obj, ['url', 'sourceUrl', 'link']);
  if (url) {
    lines.push(`Source : [${source ?? 'Source'}](${url})`);
  }

  if (lines.length > 0) {
    return lines.join('\n');
  }

  return Object.values(obj)
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join('\n')
    .trim();
}

export const briefTextSchema = z.preprocess(
  normalizeBriefTextField,
  z.string().min(1),
);

export const productPitchSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  argument: z.string().min(1),
});

export const brief3Schema = z.object({
  contact: z.string(),
  callAngle: z.string().min(1),
  productPitches: z.array(productPitchSchema).min(1),
});
