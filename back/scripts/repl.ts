import 'reflect-metadata';
import 'dotenv/config';
import * as repl from 'node:repl';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * REPL Node avec le client Prisma déjà connecté + des helpers pour le rapport
 * de synchronisation des tâches Salesforce.
 *
 *   npm run repl
 *   vas> await lastRun()                 // dernier run + ses items
 *   vas> await lastRun(5)                // 5 derniers runs (sans items)
 *   vas> await runItems('<runId>')       // détail d'un run
 *   vas> await runItems('<runId>', { action: 'skipped' })
 *   vas> await prisma.sfTaskSyncRun.count()
 *
 * `await` est disponible directement au prompt (Node >= 22).
 */
async function main(): Promise<void> {
  const prisma = new PrismaService();
  await prisma.$connect();

  console.log(
    'REPL VAS — `prisma`, `lastRun([n])`, `runItems(runId[, where])` disponibles. Ctrl-D pour quitter.',
  );
  const server = repl.start({ prompt: 'vas> ' });

  server.context.prisma = prisma;

  /** Derniers runs : items inclus si n === 1, sinon en-têtes seuls. */
  server.context.lastRun = (n = 1) =>
    prisma.sfTaskSyncRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: n,
      include: n === 1 ? { items: true } : undefined,
    });

  /** Détail (items) d'un run, filtrable (ex. `{ action: 'updated' }`). */
  server.context.runItems = (
    runId: string,
    where: Prisma.SfTaskSyncRunItemWhereInput = {},
  ) =>
    prisma.sfTaskSyncRunItem.findMany({
      where: { runId, ...where },
      orderBy: [{ action: 'asc' }, { companyName: 'asc' }],
    });

  server.on('exit', () => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

void main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
