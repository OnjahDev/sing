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

function booleanEnv(defaultValue: boolean) {
  return z.preprocess((raw) => {
    if (raw === undefined || raw === null) return defaultValue;
    if (typeof raw === 'string') {
      const trimmed = raw.trim().toLowerCase();
      if (trimmed.length === 0) return defaultValue;
      if (['1', 'true', 'yes', 'on'].includes(trimmed)) return true;
      if (['0', 'false', 'no', 'off'].includes(trimmed)) return false;
    }
    return raw;
  }, z.boolean());
}

const envSchema = z.object({
  TAVILY_API_KEY: z.string().default(''),
  TAVILY_BASE_URL: z.string().trim().url().default('https://api.tavily.com'),
  TAVILY_MAX_RESULTS: positiveIntEnv(15),
  TAVILY_TIMEOUT_MS: positiveIntEnv(15000),
  // Brief 2 — auto-discovery of reliable sector source domains (lazy, first Brief 2).
  SECTOR_DISCOVERY_ENABLED: booleanEnv(true),
  SECTOR_DISCOVERY_MAX_QUERIES: positiveIntEnv(8),
  SECTOR_DISCOVERY_TAVILY_MAX_RESULTS: positiveIntEnv(20),
  SECTOR_DISCOVERY_CANDIDATES: positiveIntEnv(50),
  SECTOR_DISCOVERY_MAX_DOMAINS: positiveIntEnv(25),
});

/**
 * Configuration de la recherche d'actualités (Tavily). Lue depuis l'environnement
 * au boot, comme {@link MistralConfigService}.
 */
@Injectable()
export class NewsSearchConfigService {
  readonly tavilyApiKey: string;
  readonly tavilyBaseUrl: string;
  readonly maxResults: number;
  readonly timeoutMs: number;
  /** Master kill-switch for the lazy sector-source discovery. */
  readonly sectorDiscoveryEnabled: boolean;
  /** Max number of Tavily seed queries per discovery run. */
  readonly sectorDiscoveryMaxQueries: number;
  /** `max_results` requested per discovery Tavily query. */
  readonly sectorDiscoveryTavilyMaxResults: number;
  /** Max candidate domains sent to the curation LLM. */
  readonly sectorDiscoveryCandidates: number;
  /** Max domains finally stored in `newsSearchDomains`. */
  readonly sectorDiscoveryMaxDomains: number;

  constructor() {
    const parsed = envSchema.parse({
      TAVILY_API_KEY: process.env.TAVILY_API_KEY,
      TAVILY_BASE_URL: process.env.TAVILY_BASE_URL,
      TAVILY_MAX_RESULTS: process.env.TAVILY_MAX_RESULTS,
      TAVILY_TIMEOUT_MS: process.env.TAVILY_TIMEOUT_MS,
      SECTOR_DISCOVERY_ENABLED: process.env.SECTOR_DISCOVERY_ENABLED,
      SECTOR_DISCOVERY_MAX_QUERIES: process.env.SECTOR_DISCOVERY_MAX_QUERIES,
      SECTOR_DISCOVERY_TAVILY_MAX_RESULTS:
        process.env.SECTOR_DISCOVERY_TAVILY_MAX_RESULTS,
      SECTOR_DISCOVERY_CANDIDATES: process.env.SECTOR_DISCOVERY_CANDIDATES,
      SECTOR_DISCOVERY_MAX_DOMAINS: process.env.SECTOR_DISCOVERY_MAX_DOMAINS,
    });
    this.tavilyApiKey = parsed.TAVILY_API_KEY;
    this.tavilyBaseUrl = parsed.TAVILY_BASE_URL.replace(/\/+$/, '');
    this.maxResults = parsed.TAVILY_MAX_RESULTS;
    this.timeoutMs = parsed.TAVILY_TIMEOUT_MS;
    this.sectorDiscoveryEnabled = parsed.SECTOR_DISCOVERY_ENABLED;
    this.sectorDiscoveryMaxQueries = parsed.SECTOR_DISCOVERY_MAX_QUERIES;
    this.sectorDiscoveryTavilyMaxResults =
      parsed.SECTOR_DISCOVERY_TAVILY_MAX_RESULTS;
    this.sectorDiscoveryCandidates = parsed.SECTOR_DISCOVERY_CANDIDATES;
    this.sectorDiscoveryMaxDomains = parsed.SECTOR_DISCOVERY_MAX_DOMAINS;
  }

  hasApiKey(): boolean {
    return this.tavilyApiKey.trim().length > 0;
  }
}
