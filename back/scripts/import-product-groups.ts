import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../src/lib/current-datalake-session';
import { importProductGroupsFromSessionCache } from './lib/import-product-groups-from-session';
import { syncProductGroupsFromRecommendations } from './lib/sync-product-groups-from-recommendations';
import { findLatestGeneration } from './lib/reco-generation';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL manquant');
  }
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

async function main(): Promise<void> {
  const sessionId = defaultSessionIdFromEnv();
  const prisma = createPrisma();
  try {
    const fromCache = await importProductGroupsFromSessionCache(prisma, {
      sessionId,
      dryRun: process.argv.includes('--dry-run'),
      acceptAll: true,
    });
    if (fromCache.source === 'session-cache') {
      return;
    }

    const recoPath =
      process.env.COMEXPOSIUM_RECO_PRODUITS_CSV?.trim() ||
      findLatestGeneration()?.recommendations;
    if (!recoPath) {
      throw new Error(
        'Aucun cache groupes session ni recommendations.csv — lancez data:provision-session.',
      );
    }
    console.warn(`Fallback déprécié : sync depuis ${recoPath}`);
    await syncProductGroupsFromRecommendations(prisma, {
      recommendationsPath: recoPath,
      sessionId,
      dryRun: process.argv.includes('--dry-run'),
      acceptAll: true,
      mock: process.argv.includes('--mock') || process.env.LLM_MODE === 'MOCK',
      force: process.argv.includes('--force'),
    });
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
