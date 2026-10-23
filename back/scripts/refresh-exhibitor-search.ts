import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { refreshAllExhibitorSearchDocuments } from './lib/exhibitor-search-document';

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL ?? ''),
  });
  try {
    const count = await refreshAllExhibitorSearchDocuments(prisma);
    console.log(`OK : ${count} search_document exposant(s) recalculé(s).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
