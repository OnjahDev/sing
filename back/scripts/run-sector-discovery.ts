import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { MistralConfigService } from '../src/mistral/mistral.config';
import { LlmCallQueue } from '../src/mistral/llm-call-queue.service';
import { MistralClient } from '../src/mistral/mistral.client';
import { MistralConversationsClient } from '../src/mistral/mistral-conversations.client';
import { MistralAgentProvisioner } from '../src/mistral/mistral-agent.provisioner';
import { LlmService } from '../src/llm/llm.service';
import type { AppSettingService } from '../src/app-settings/app-setting.service';
import { NewsSearchConfigService } from '../src/commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../src/commercial-action-plan/news-verification/tavily-search.provider';
import {
  SectorSourceDiscoveryService,
  type SectorSourceSeed,
} from '../src/commercial-action-plan/sector-source-discovery.service';
import type { PrismaService } from '../src/prisma/prisma.service';

/**
 * Exécute la VRAIE découverte auto de sources sectorielles
 * (`SectorSourceDiscoveryService.rediscover`) pour Rétromobile 2027, 100 % en local.
 *
 * La base étant hors-ligne (VM), on injecte un Prisma stub : la persistance
 * (`expoSession.update`) est un no-op, mais TOUTE la logique métier (requêtes seed
 * dérivées du secteur → fan-out Tavily → curation LLM « Deep Search ») est celle de
 * la prod, inchangée. Les domaines retenus sont écrits dans un JSON consommé ensuite
 * par le diagnostic funnel pour rejouer la recherche AVEC presse spécialisée.
 *
 *   npx tsx scripts/run-sector-discovery.ts
 */

const OUTPUT_PATH = 'scripts/retromobile-sector-domains.json';

/**
 * Seed Rétromobile 2027. En prod il vient de `ExpoSession` (secteur, site salon) ;
 * reconstruit ici fidèlement faute d'accès base.
 */
const SEED: SectorSourceSeed = {
  sector: 'automobile de collection',
  salonName: 'RETROMOBILE',
  displayName: 'Rétromobile 2027',
  salonWebsiteUrl: 'https://www.retromobile.com',
  locale: 'fr-FR',
};

const stubSettings = {
  getModelTier: () => Promise.resolve('MEDIUM' as const),
  getModelTemperature: () => Promise.resolve(null),
  getSearchTemperature: () => Promise.resolve(0.2),
} as unknown as AppSettingService;

/** Prisma stub : aucune écriture réelle (base offline). */
const stubPrisma = {
  expoSession: {
    findUnique: () => Promise.resolve(null),
    update: () => Promise.resolve({}),
  },
} as unknown as PrismaService;

async function main(): Promise<void> {
  const searchConfig = new NewsSearchConfigService();
  if (!searchConfig.hasApiKey()) {
    console.error('TAVILY_API_KEY absente de back/.env.');
    process.exit(1);
  }
  const mistralConfig = new MistralConfigService();
  if (!mistralConfig.hasApiKey()) {
    console.error('MISTRAL_API_KEY absente de back/.env.');
    process.exit(1);
  }

  const llm = new LlmService(
    mistralConfig,
    new LlmCallQueue(mistralConfig),
    new MistralClient(mistralConfig),
    new MistralConversationsClient(mistralConfig),
    new MistralAgentProvisioner(mistralConfig),
    stubSettings,
  );
  const search = new TavilySearchProvider(searchConfig);
  const discovery = new SectorSourceDiscoveryService(
    stubPrisma,
    llm,
    search,
    searchConfig,
  );

  console.log(
    `Découverte sources — secteur « ${SEED.sector} » · ${searchConfig.sectorDiscoveryMaxQueries} requêtes × ${searchConfig.sectorDiscoveryTavilyMaxResults} résultats · max ${searchConfig.sectorDiscoveryMaxDomains} domaines…`,
  );

  // `rediscover` force le run et contourne le garde-fou durable + le kill-switch.
  const domains = await discovery.rediscover('retromobile-2027-local', SEED);

  console.log(`\n${domains.length} domaine(s) retenu(s) :`);
  domains.forEach((d, i) =>
    console.log(`  ${String(i + 1).padStart(2)}. ${d}`),
  );

  writeFileSync(OUTPUT_PATH, `${JSON.stringify(domains, null, 2)}\n`, 'utf8');
  console.log(`\nÉcrit dans back/${OUTPUT_PATH}`);
}

main().catch((err: unknown) => {
  console.error(
    '\nÉchec découverte :',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
