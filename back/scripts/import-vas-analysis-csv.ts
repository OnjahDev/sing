import 'dotenv/config';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  defaultVasAnalysisSession,
  defaultVasAnalysisCsvPaths,
  importVasAnalysisFromCsv,
} from './lib/vas-analysis-csv-import';

function parseArgs(argv: string[]): {
  dryRun: boolean;
  session: string;
  productCsvPath: string;
  fidelityCsvPath: string;
} {
  const dryRun = argv.includes('--dry-run');
  let session = defaultVasAnalysisSession();
  const sessionIdx = argv.indexOf('--session');
  if (sessionIdx !== -1 && argv[sessionIdx + 1]) {
    session = argv[sessionIdx + 1];
  }
  const defaults = defaultVasAnalysisCsvPaths();
  let productCsvPath = defaults.productCsvPath;
  let fidelityCsvPath = defaults.fidelityCsvPath;
  const pIdx = argv.indexOf('--product-csv');
  if (pIdx !== -1 && argv[pIdx + 1]) {
    productCsvPath = path.resolve(argv[pIdx + 1]);
  }
  const fIdx = argv.indexOf('--fidelity-csv');
  if (fIdx !== -1 && argv[fIdx + 1]) {
    fidelityCsvPath = path.resolve(argv[fIdx + 1]);
  }
  return { dryRun, session, productCsvPath, fidelityCsvPath };
}

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL manquant');
  }
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const prisma = createPrisma();
  try {
    await importVasAnalysisFromCsv(prisma, {
      dryRun: args.dryRun,
      sessionId: args.session,
      paths: {
        productCsvPath: args.productCsvPath,
        fidelityCsvPath: args.fidelityCsvPath,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
