import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../src/lib/current-datalake-session';
import {
  provisionSessionData,
  type ProvisioningStep,
} from '../src/session/provisioning/session-provisioning.service';
import { enrichProductGroupRows } from './lib/enrich-product-group-rows';

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL manquant');
  }
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

function parseSteps(argv: string[]): ProvisioningStep[] {
  if (argv.includes('--taxonomy-only')) {
    return ['taxonomy'];
  }
  const stepsArg = argv.find((a) => a.startsWith('--steps='));
  if (stepsArg) {
    const raw = stepsArg.slice('--steps='.length);
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is ProvisioningStep => s === 'taxonomy' || s === 'groups');
  }
  return ['taxonomy', 'groups'];
}

function parseSessionId(argv: string[]): string {
  const fromFlag = argv.find((a) => a.startsWith('--session='));
  if (fromFlag) {
    return fromFlag.slice('--session='.length).trim();
  }
  const idx = argv.indexOf('--session');
  if (idx >= 0 && argv[idx + 1]) {
    return argv[idx + 1].trim();
  }
  return defaultSessionIdFromEnv();
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const sessionId = parseSessionId(argv);
  const steps = parseSteps(argv);
  const mock = argv.includes('--mock') || process.env.LLM_MODE === 'MOCK';
  const force = argv.includes('--force');
  const dryRun = argv.includes('--dry-run');
  const importGroups = argv.includes('--import-groups');

  const prisma = createPrisma();
  try {
    console.log(
      `Provisioning session ${sessionId} — steps=${steps.join(',')} mock=${mock} force=${force}`,
    );
    const result = await provisionSessionData(prisma, sessionId, {
      steps,
      mock,
      force,
      dryRun,
      importGroupsToDb: importGroups,
      enrichGroupRows: enrichProductGroupRows,
      onLog: (msg) => console.log(msg),
    });
    console.log('Terminé :', JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
