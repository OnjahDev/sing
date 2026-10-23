import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { getSessionInputDir } from '../../lib/data-paths';
import { MistralClient } from '../../mistral/mistral.client';
import { MistralConfigService } from '../../mistral/mistral.config';

type TranslateOptions = {
  mock?: boolean;
  force?: boolean;
  sessionId: string;
  onLog?: (message: string) => void;
};

type EnResult = { labelEn: string; needsReview: boolean };

function cachePath(sessionId: string): string {
  return path.join(getSessionInputDir(sessionId), 'taxonomy-en-cache.json');
}

type EnCacheFile = Record<
  string,
  { labelEn: string; needsReview: boolean; cachedAt: string }
>;

function readCache(sessionId: string): EnCacheFile {
  const file = cachePath(sessionId);
  if (!fs.existsSync(file)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as EnCacheFile;
  } catch {
    return {};
  }
}

function writeCache(sessionId: string, cache: EnCacheFile): void {
  const file = cachePath(sessionId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cache, null, 2), 'utf-8');
}

const translationSchema = z.object({
  labelEn: z.string().min(1).max(200),
});

async function translateOneLabel(
  labelFr: string,
  mock: boolean,
  onLog?: (message: string) => void,
): Promise<EnResult> {
  if (mock) {
    return { labelEn: labelFr, needsReview: true };
  }

  const mistralCfg = new MistralConfigService();
  if (!mistralCfg.hasApiKey()) {
    onLog?.('Mistral absent — fallback FR pour traduction taxonomy EN');
    return { labelEn: labelFr, needsReview: true };
  }

  const client = new MistralClient(mistralCfg);
  const raw = await client.chatJson({
    systemPrompt:
      'Translate French B2B exhibitor taxonomy labels to concise English. ' +
      'Return JSON {"labelEn":"..."} only.',
    userPrompt: labelFr,
    timeoutMs: mistralCfg.requestTimeoutMs,
    model: mistralCfg.model,
  });
  const parsed = translationSchema.safeParse(raw);
  if (!parsed.success) {
    return { labelEn: labelFr, needsReview: true };
  }
  return { labelEn: parsed.data.labelEn, needsReview: false };
}

/** Traduction EN des libellés taxonomy (cache disque par session). */
export async function translateTaxonomyLabelsEn(
  labelsFr: string[],
  options: TranslateOptions,
): Promise<Map<string, EnResult>> {
  const unique = [...new Set(labelsFr.map((l) => l.trim()).filter(Boolean))];
  const out = new Map<string, EnResult>();
  const cache = options.force ? {} : readCache(options.sessionId);
  const toTranslate: string[] = [];

  for (const labelFr of unique) {
    const hit = cache[labelFr];
    if (hit && !options.force) {
      out.set(labelFr, {
        labelEn: hit.labelEn,
        needsReview: hit.needsReview,
      });
    } else {
      toTranslate.push(labelFr);
    }
  }

  for (const labelFr of toTranslate) {
    try {
      const result = await translateOneLabel(
        labelFr,
        options.mock ?? false,
        options.onLog,
      );
      out.set(labelFr, result);
      cache[labelFr] = {
        labelEn: result.labelEn,
        needsReview: result.needsReview,
        cachedAt: new Date().toISOString(),
      };
    } catch (err) {
      options.onLog?.(
        `Traduction EN échouée pour ${JSON.stringify(labelFr)} : ${(err as Error).message} — fallback FR`,
      );
      out.set(labelFr, { labelEn: labelFr, needsReview: true });
      cache[labelFr] = {
        labelEn: labelFr,
        needsReview: true,
        cachedAt: new Date().toISOString(),
      };
    }
  }

  if (toTranslate.length > 0) {
    writeCache(options.sessionId, cache);
  }

  return out;
}
