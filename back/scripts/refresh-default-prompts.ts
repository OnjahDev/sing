import 'dotenv/config';

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { readDefaultPromptContent } from '../src/app-settings/session-prompt-seed.service';

/**
 * Réaligne le `content` des prompts PAR DÉFAUT (isDefault=true) de chaque salon
 * sur les templates versionnés (`data/input/prompts/*.md`, repli `back/prompts/*.md`),
 * via la même source que le seed (`readDefaultPromptContent`).
 *
 * Pourquoi : le contenu d'un prompt est FIGÉ en base au moment du seed de la
 * session. Mettre à jour les `.md` (ex. variabilisation `{salon.nom}`) ne touche
 * pas les sessions déjà seedées. Ce script propage la mise à jour sans recréer
 * les lignes : les `id` sont conservés, donc les sélections de prompt actif
 * (Settings `…:activeSystemPromptId`, etc.) restent valides.
 *
 * Périmètre : UNIQUEMENT les prompts `isDefault`. Les prompts personnalisés
 * (créés/édités par l'admin) ne sont jamais touchés.
 *
 * Usage :
 *   npm run data:refresh-prompts -- --dry-run            # aperçu, n'écrit rien
 *   npm run data:refresh-prompts                         # tous les salons
 *   npm run data:refresh-prompts -- --session <id>       # un seul salon
 */

function createPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL manquant');
  return new PrismaClient({ adapter: new PrismaPg(url) });
}

function parseArgs(argv: string[]): {
  dryRun: boolean;
  sessionId: string | null;
} {
  const sessIdx = argv.indexOf('--session');
  return {
    dryRun: argv.includes('--dry-run'),
    sessionId: sessIdx !== -1 && argv[sessIdx + 1] ? argv[sessIdx + 1] : null,
  };
}

async function main(): Promise<void> {
  const { dryRun, sessionId } = parseArgs(process.argv.slice(2));
  const prisma = createPrisma();
  try {
    const sessions = await prisma.expoSession.findMany({
      where: sessionId ? { id: sessionId.trim() } : undefined,
      select: { id: true, salonName: true },
      orderBy: { id: 'asc' },
    });
    if (sessions.length === 0) {
      console.log(
        sessionId
          ? `✗ salon introuvable : ${sessionId}`
          : 'ℹ aucun salon en base',
      );
      return;
    }

    let updated = 0;
    let unchanged = 0;
    for (const session of sessions) {
      const defaults = await prisma.prompt.findMany({
        where: { sessionId: session.id, isDefault: true },
        select: { id: true, type: true, content: true },
      });
      for (const prompt of defaults) {
        const fresh = readDefaultPromptContent(prompt.type);
        if (fresh === prompt.content) {
          unchanged++;
          continue;
        }
        console.log(
          `${dryRun ? '[dry-run] ' : ''}↻ ${session.salonName} (${session.id}) · ${prompt.type}`,
        );
        if (!dryRun) {
          await prisma.prompt.update({
            where: { id: prompt.id },
            data: { content: fresh },
          });
        }
        updated++;
      }
    }

    console.log(
      `${dryRun ? '[dry-run] ' : '✓ '}${updated} prompt(s) ${dryRun ? 'à mettre à jour' : 'mis à jour'} · ${unchanged} inchangé(s) · ${sessions.length} salon(s)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    '✗ refresh-default-prompts : ',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
