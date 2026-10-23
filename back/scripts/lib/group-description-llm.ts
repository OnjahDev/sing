import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { LlmCallQueue } from '../../src/mistral/llm-call-queue.service';
import {
  MistralClient,
  MistralHttpError,
} from '../../src/mistral/mistral.client';
import { MistralConfigService } from '../../src/mistral/mistral.config';
import { stripHtml } from './strip-html';

export const groupDescriptionSchema = z.object({
  descriptionFr: z.string().min(40).max(600),
  descriptionEn: z.string().min(40).max(600),
  confidence: z.enum(['high', 'medium', 'low']),
});

export type GroupDescriptionResult = z.infer<typeof groupDescriptionSchema>;

export type GroupVariantInput = {
  code: string;
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
};

export type GenerateGroupDescriptionOptions = {
  groupNameFr: string;
  variants: GroupVariantInput[];
  mock?: boolean;
  /** Journalisation optionnelle (ex. script enrich). */
  onLog?: (message: string) => void;
};

const MAX_MISTRAL_ATTEMPTS = 6;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableMistralError(err: unknown): boolean {
  return (
    err instanceof MistralHttpError &&
    (err.status === 429 || err.status === 503 || err.status === 502)
  );
}

function loadPrompt(filename: string): string {
  return fs.readFileSync(
    path.join(__dirname, '../../prompts', filename),
    'utf-8',
  );
}

function buildUserPrompt(
  groupNameFr: string,
  variants: GroupVariantInput[],
): string {
  const lines = variants.map((v) => {
    const descFr = v.descriptionFr
      ? stripHtml(v.descriptionFr).slice(0, 500)
      : '';
    const descEn = v.descriptionEn
      ? stripHtml(v.descriptionEn).slice(0, 500)
      : '';
    return [
      `- code: ${v.code}`,
      `  nameFr: ${v.nameFr}`,
      `  nameEn: ${v.nameEn}`,
      descFr ? `  descriptionFr: ${descFr}` : '',
      descEn ? `  descriptionEn: ${descEn}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return `Groupe: ${groupNameFr}\n\nVariantes:\n${lines.join('\n\n')}`;
}

function isPerProductResponse(
  raw: Record<string, unknown>,
  variants: GroupVariantInput[],
): boolean {
  const keys = Object.keys(raw);
  if (keys.length === 0) {
    return false;
  }
  const variantCodes = new Set(variants.map((v) => v.code));
  const matched = keys.filter((k) => variantCodes.has(k));
  return matched.length >= 2 || (matched.length === 1 && keys.length === 1);
}

/** Accepte le format groupe ou récupère via fallback catalogue si le modèle répond par code produit. */
export function parseGroupDescriptionResponse(
  raw: unknown,
  variants: GroupVariantInput[],
  onLog?: (message: string) => void,
): GroupDescriptionResult {
  const direct = groupDescriptionSchema.safeParse(raw);
  if (direct.success) {
    return direct.data;
  }

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    if (isPerProductResponse(record, variants)) {
      onLog?.(
        'Réponse LLM structurée par code produit — description groupe dérivée du catalogue SILMO',
      );
      return mockDescription(variants);
    }
  }

  return groupDescriptionSchema.parse(raw);
}

function mockDescription(
  variants: GroupVariantInput[],
): GroupDescriptionResult {
  const rep = variants.find((v) => v.descriptionFr?.trim()) ?? variants[0];
  const fr = rep?.descriptionFr
    ? stripHtml(rep.descriptionFr).slice(0, 400)
    : (rep?.nameFr ?? 'Offre catalogue');
  const en = rep?.descriptionEn
    ? stripHtml(rep.descriptionEn).slice(0, 400)
    : (rep?.nameEn ?? rep?.nameFr ?? 'Catalog offer');
  return {
    descriptionFr: fr,
    descriptionEn: en,
    confidence: 'medium',
  };
}

export async function generateGroupDescription(
  options: GenerateGroupDescriptionOptions,
): Promise<GroupDescriptionResult> {
  if (options.mock) {
    return mockDescription(options.variants);
  }

  const config = new MistralConfigService();
  if (!config.hasApiKey()) {
    return mockDescription(options.variants);
  }

  const queue = new LlmCallQueue(config);
  const client = new MistralClient(config);
  const systemPrompt = loadPrompt('product-group-system.md');
  let userPrompt = buildUserPrompt(options.groupNameFr, options.variants);

  const log = options.onLog ?? (() => {});

  for (let attempt = 1; attempt <= MAX_MISTRAL_ATTEMPTS; attempt++) {
    const slot = await queue.acquire(config.queueTimeoutMs);
    try {
      let formatRetried = false;
      while (true) {
        const raw = await client.chatJson({
          systemPrompt,
          userPrompt,
          timeoutMs: config.requestTimeoutMs,
          // Script standalone (hors DB) : modèle de l'env, pas de température.
          model: config.model,
          temperature: null,
        });
        try {
          return parseGroupDescriptionResponse(raw, options.variants, log);
        } catch (parseErr) {
          if (!formatRetried) {
            formatRetried = true;
            log(
              'Format JSON inattendu — nouvel appel avec consigne de format strict',
            );
            userPrompt = `${userPrompt}\n\nRAPPEL : un seul objet JSON avec exactement les clés descriptionFr, descriptionEn, confidence (pas de clé par code produit).`;
            continue;
          }
          throw parseErr;
        }
      }
    } catch (err) {
      if (isRetryableMistralError(err) && attempt < MAX_MISTRAL_ATTEMPTS) {
        const waitMs = Math.min(2000 * 2 ** (attempt - 1), 60_000);
        const status = err instanceof MistralHttpError ? err.status : 'inconnu';
        log(
          `Mistral HTTP ${status} — nouvel essai ${attempt + 1}/${MAX_MISTRAL_ATTEMPTS} dans ${Math.round(waitMs / 1000)} s…`,
        );
        await sleep(waitMs);
        userPrompt = buildUserPrompt(options.groupNameFr, options.variants);
        continue;
      }
      throw err;
    } finally {
      slot.release();
    }
  }

  throw new Error('Échec Mistral après plusieurs tentatives');
}
