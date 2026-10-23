import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { slugifySession } from '../src/lib/data-paths';
import { seedPromptsForSession } from '../src/app-settings/session-prompt-seed.service';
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

type CreateSessionArgs = {
  dataLakeSessionLabel: string;
  codeAnalytique: string;
  salonName: string;
  year: number;
  displayName: string;
  sessionId?: string;
  previousSessionId?: string;
  steps: ProvisioningStep[];
  mock: boolean;
  force: boolean;
  dryRun: boolean;
};

function parseArgs(argv: string[]): CreateSessionArgs {
  const get = (flag: string): string | undefined => {
    const eq = argv.find((a) => a.startsWith(`${flag}=`));
    if (eq) return eq.slice(flag.length + 1).trim();
    const idx = argv.indexOf(flag);
    if (idx >= 0 && argv[idx + 1]) return argv[idx + 1].trim();
    return undefined;
  };

  const dataLakeSessionLabel =
    get('--label') ||
    get('--data-lake-label') ||
    process.env.COMEXPOSIUM_CURRENT_SESSION?.trim();
  if (!dataLakeSessionLabel) {
    throw new Error(
      'Label datalake requis (--label "SILMO PARIS 2026" ou COMEXPOSIUM_CURRENT_SESSION).',
    );
  }

  const codeAnalytique = get('--code-analytique');
  const salonName = get('--salon-name');
  const yearRaw = get('--year');
  const displayName = get('--display-name') || dataLakeSessionLabel;

  if (!codeAnalytique || !salonName || !yearRaw) {
    throw new Error(
      'Arguments requis : --code-analytique, --salon-name, --year (ex. TRUSTECH 2026).',
    );
  }

  const year = Number.parseInt(yearRaw, 10);
  if (!Number.isFinite(year)) {
    throw new Error(`Année invalide : ${yearRaw}`);
  }

  let steps: ProvisioningStep[] = ['taxonomy', 'groups'];
  if (argv.includes('--taxonomy-only')) {
    steps = ['taxonomy'];
  } else {
    const stepsArg = get('--steps');
    if (stepsArg) {
      steps = stepsArg
        .split(',')
        .map((s) => s.trim())
        .filter(
          (s): s is ProvisioningStep => s === 'taxonomy' || s === 'groups',
        );
    }
  }

  return {
    dataLakeSessionLabel,
    codeAnalytique,
    salonName,
    year,
    displayName,
    sessionId: get('--session') || get('--id'),
    previousSessionId: get('--previous-session'),
    steps,
    mock: argv.includes('--mock') || process.env.LLM_MODE === 'MOCK',
    force: argv.includes('--force'),
    dryRun: argv.includes('--dry-run'),
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const sessionId =
    args.sessionId?.trim() || slugifySession(args.dataLakeSessionLabel);

  const prisma = createPrisma();
  try {
    const existing = await prisma.expoSession.findUnique({
      where: { id: sessionId },
    });
    if (!existing) {
      await prisma.expoSession.create({
        data: {
          id: sessionId,
          dataLakeSessionLabel: args.dataLakeSessionLabel,
          codeAnalytique: args.codeAnalytique,
          salonName: args.salonName,
          year: args.year,
          displayName: args.displayName,
          isActive: true,
          previousSessionId: args.previousSessionId?.trim() || null,
        },
      });
      console.log(`Session créée : ${sessionId}`);
    } else {
      console.log(`Session existante : ${sessionId} — provisioning uniquement`);
    }

    if (!args.dryRun) {
      await seedPromptsForSession(prisma, sessionId);
      console.log(`Prompts par défaut initialisés : ${sessionId}`);
    }

    const result = await provisionSessionData(prisma, sessionId, {
      steps: args.steps,
      mock: args.mock,
      force: args.force,
      dryRun: args.dryRun,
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
