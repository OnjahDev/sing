import { Injectable } from '@nestjs/common';
import { z } from 'zod';

function positiveIntEnv(defaultValue: number) {
  return z.preprocess((raw) => {
    if (raw === undefined || raw === null) return defaultValue;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed.length === 0) return defaultValue;
      return Number(trimmed);
    }
    return raw;
  }, z.number().int().positive());
}

const envSchema = z.object({
  LINKUP_API_KEY: z.string().default(''),
  LINKUP_BASE_URL: z.string().trim().url().default('https://api.linkup.so/v1'),
  LINKUP_MAX_RESULTS: positiveIntEnv(15),
  LINKUP_TIMEOUT_MS: positiveIntEnv(20000),
  // `standard` = recherche agentique (équivalent fonctionnel du `advanced` Tavily) ;
  // `deep` = itératif (bien plus lent) ; `fast` = sous-seconde, recall plus faible.
  LINKUP_DEPTH: z.enum(['fast', 'standard', 'deep']).default('standard'),
});

/**
 * Configuration de la recherche d'actualités Linkup — alternative à Tavily derrière la
 * même interface {@link NewsSearchProvider}. Lue depuis l'environnement au boot, comme
 * {@link NewsSearchConfigService}.
 */
@Injectable()
export class LinkupSearchConfigService {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly maxResults: number;
  readonly timeoutMs: number;
  readonly depth: 'fast' | 'standard' | 'deep';

  constructor() {
    const parsed = envSchema.parse({
      LINKUP_API_KEY: process.env.LINKUP_API_KEY,
      LINKUP_BASE_URL: process.env.LINKUP_BASE_URL,
      LINKUP_MAX_RESULTS: process.env.LINKUP_MAX_RESULTS,
      LINKUP_TIMEOUT_MS: process.env.LINKUP_TIMEOUT_MS,
      LINKUP_DEPTH: process.env.LINKUP_DEPTH,
    });
    this.apiKey = parsed.LINKUP_API_KEY;
    this.baseUrl = parsed.LINKUP_BASE_URL.replace(/\/+$/, '');
    this.maxResults = parsed.LINKUP_MAX_RESULTS;
    this.timeoutMs = parsed.LINKUP_TIMEOUT_MS;
    this.depth = parsed.LINKUP_DEPTH;
  }

  hasApiKey(): boolean {
    return this.apiKey.trim().length > 0;
  }
}
