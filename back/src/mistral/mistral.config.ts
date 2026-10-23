import { Injectable, Logger } from '@nestjs/common';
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

function booleanEnv(defaultValue: boolean) {
  return z.preprocess((raw) => {
    if (raw === undefined || raw === null) return defaultValue;
    if (typeof raw === 'string') {
      const trimmed = raw.trim().toLowerCase();
      if (trimmed.length === 0) return defaultValue;
      return trimmed === '1' || trimmed === 'true' || trimmed === 'yes';
    }
    return Boolean(raw);
  }, z.boolean());
}

const webSearchTypeSchema = z.enum(['web_search', 'web_search_premium']);

const envSchema = z.object({
  MISTRAL_API_KEY: z.string().default(''),
  MISTRAL_MODEL: z.string().trim().min(1).default('mistral-small-latest'),
  MISTRAL_API_BASE_URL: z
    .string()
    .trim()
    .url()
    .default('https://api.mistral.ai/v1'),
  MISTRAL_CONCURRENCY: positiveIntEnv(1),
  MISTRAL_QUEUE_TIMEOUT_MS: positiveIntEnv(60000),
  MISTRAL_REQUEST_TIMEOUT_MS: positiveIntEnv(30000),
  MISTRAL_FILES_TIMEOUT_MS: positiveIntEnv(120000),
  MISTRAL_WEB_SEARCH_ENABLED: booleanEnv(true),
  MISTRAL_WEB_SEARCH_TYPE: webSearchTypeSchema.default('web_search'),
  /** Timeout HTTP dédié aux appels avec `web_search` (recherches plus longues). */
  MISTRAL_WEB_SEARCH_REQUEST_TIMEOUT_MS: positiveIntEnv(120000),
});

export type MistralWebSearchType = z.infer<typeof webSearchTypeSchema>;

export type MistralConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
  concurrency: number;
  queueTimeoutMs: number;
  requestTimeoutMs: number;
  filesTimeoutMs: number;
  webSearchEnabled: boolean;
  webSearchType: MistralWebSearchType;
  webSearchRequestTimeoutMs: number;
};

@Injectable()
export class MistralConfigService implements MistralConfig {
  private readonly logger = new Logger(MistralConfigService.name);
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly concurrency: number;
  readonly queueTimeoutMs: number;
  readonly requestTimeoutMs: number;
  readonly filesTimeoutMs: number;
  readonly webSearchEnabled: boolean;
  readonly webSearchType: MistralWebSearchType;
  readonly webSearchRequestTimeoutMs: number;

  constructor() {
    const parsed = envSchema.parse({
      MISTRAL_API_KEY: process.env.MISTRAL_API_KEY,
      MISTRAL_MODEL: process.env.MISTRAL_MODEL,
      MISTRAL_API_BASE_URL: process.env.MISTRAL_API_BASE_URL,
      MISTRAL_CONCURRENCY: process.env.MISTRAL_CONCURRENCY,
      MISTRAL_QUEUE_TIMEOUT_MS: process.env.MISTRAL_QUEUE_TIMEOUT_MS,
      MISTRAL_REQUEST_TIMEOUT_MS: process.env.MISTRAL_REQUEST_TIMEOUT_MS,
      MISTRAL_FILES_TIMEOUT_MS: process.env.MISTRAL_FILES_TIMEOUT_MS,
      MISTRAL_WEB_SEARCH_ENABLED: process.env.MISTRAL_WEB_SEARCH_ENABLED,
      MISTRAL_WEB_SEARCH_TYPE: process.env.MISTRAL_WEB_SEARCH_TYPE,
      MISTRAL_WEB_SEARCH_REQUEST_TIMEOUT_MS:
        process.env.MISTRAL_WEB_SEARCH_REQUEST_TIMEOUT_MS,
    });
    this.apiKey = parsed.MISTRAL_API_KEY;
    this.model = parsed.MISTRAL_MODEL;
    this.baseUrl = parsed.MISTRAL_API_BASE_URL.replace(/\/+$/, '');
    this.concurrency = parsed.MISTRAL_CONCURRENCY;
    this.queueTimeoutMs = parsed.MISTRAL_QUEUE_TIMEOUT_MS;
    this.requestTimeoutMs = parsed.MISTRAL_REQUEST_TIMEOUT_MS;
    this.filesTimeoutMs = parsed.MISTRAL_FILES_TIMEOUT_MS;
    this.webSearchEnabled = parsed.MISTRAL_WEB_SEARCH_ENABLED;
    this.webSearchType = parsed.MISTRAL_WEB_SEARCH_TYPE;
    this.webSearchRequestTimeoutMs =
      parsed.MISTRAL_WEB_SEARCH_REQUEST_TIMEOUT_MS;

    if (this.apiKey.trim().length === 0) {
      this.logger.warn(
        'MISTRAL_API_KEY est vide : le mode LLM=LIVE échouera tant que la clé ne sera pas renseignée.',
      );
    }
  }

  hasApiKey(): boolean {
    return this.apiKey.trim().length > 0;
  }
}
