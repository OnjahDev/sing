import 'reflect-metadata';
import 'dotenv/config';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Rapport a posteriori des synchronisations de tâches Salesforce.
 *
 * Sans accès Salesforce, ce rapport restitue ce que le système a tenté d'écrire
 * à chaque recalcul des scores : action par exposant, diff VAS avant→après,
 * payload SF, commercial owner, motif de skip.
 */

type Format = 'table' | 'csv' | 'json';

type ParsedArgs = {
  runId: string | null;
  recoJobId: string | null;
  since: string | null;
  exhibitor: string | null;
  /** Nombre de runs récents demandé (`--last`) ; null si non précisé. */
  limit: number | null;
  /** Action filtrée pour le détail (`--action`). */
  action: string | null;
  /** En-têtes de run seuls, en JSON (pour outillage : wizard admin). */
  list: boolean;
  /** Ne garde que les runs ayant agi (created+updated > 0). */
  acted: boolean;
  format: Format;
  help: boolean;
};

function printUsage(): void {
  console.error(
    [
      'Usage:',
      '  npm run sf-report                       Dernier run',
      '  npm run sf-report -- --run <id>         Run précis',
      '  npm run sf-report -- --job <recoJobId>  Runs d’un RecoJob',
      '  npm run sf-report -- --since 2026-06-01 Runs depuis une date',
      '  npm run sf-report -- --last 5           5 derniers runs',
      '',
      'Options:',
      '  --run <id>            Cible un SfTaskSyncRun précis',
      '  --job <recoJobId>     Runs liés à un RecoJob',
      '  --since <ISO date>    Runs démarrés depuis cette date',
      '  --last <n>            Nombre de runs récents (défaut: 1)',
      '  --exhibitor "<nom>"   Filtre le détail par nom d’exposant (contient)',
      '  --action <action>     Filtre le détail par action (created|updated|unchanged|skipped)',
      '  --acted               Ne garde que les runs ayant agi (created+updated > 0)',
      '  --list                En-têtes de run seuls, en JSON (outillage)',
      '  --format table|csv|json   Format de sortie (défaut: table)',
      '  -h, --help            Cette aide',
    ].join('\n'),
  );
}

function parseArgs(argv: string[]): ParsedArgs {
  const get = (flag: string): string | null => {
    const idx = argv.indexOf(flag);
    return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : null;
  };
  const format = (get('--format') ?? 'table') as Format;
  const lastRaw = get('--last');
  const limit = lastRaw ? Math.max(1, Number.parseInt(lastRaw, 10) || 1) : null;
  return {
    runId: get('--run'),
    recoJobId: get('--job'),
    since: get('--since'),
    exhibitor: get('--exhibitor'),
    limit,
    action: get('--action'),
    list: argv.includes('--list'),
    acted: argv.includes('--acted'),
    format: ['table', 'csv', 'json'].includes(format) ? format : 'table',
    help: argv.includes('--help') || argv.includes('-h'),
  };
}

function dec(value: Prisma.Decimal | null): number | null {
  return value == null ? null : value.toNumber();
}

function fmtNum(n: number | null): string {
  return n == null ? '∅' : String(n);
}

/** `12→8` (ou `=8` à la création, `8` si inchangé). */
function diffCell(before: number | null, after: number | null): string {
  if (before == null && after == null) {
    return '';
  }
  if (before == null) {
    return `=${fmtNum(after)}`;
  }
  if (before === after) {
    return fmtNum(after);
  }
  return `${fmtNum(before)}→${fmtNum(after)}`;
}

function pad(s: string, width: number): string {
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const prisma = new PrismaService();
  await prisma.$connect();

  try {
    const where: Prisma.SfTaskSyncRunWhereInput = {};
    if (args.runId) {
      where.id = args.runId;
    }
    if (args.recoJobId) {
      where.recoJobId = args.recoJobId;
    }
    if (args.since) {
      const since = new Date(args.since);
      if (Number.isNaN(since.getTime())) {
        throw new Error(`Date --since invalide : « ${args.since} »`);
      }
      where.startedAt = { gte: since };
    }
    if (args.acted) {
      where.OR = [{ created: { gt: 0 } }, { updated: { gt: 0 } }];
    }

    // Mode --list : en-têtes de run seuls, JSON compact (outillage / wizard admin).
    if (args.list) {
      const headers = await prisma.sfTaskSyncRun.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        take: args.limit ?? 50,
      });
      console.log(JSON.stringify(headers));
      return;
    }

    const take = args.runId
      ? 1
      : args.since || args.recoJobId
        ? 200
        : (args.limit ?? 1);
    const itemWhere: Prisma.SfTaskSyncRunItemWhereInput = {};
    if (args.exhibitor) {
      itemWhere.companyName = { contains: args.exhibitor, mode: 'insensitive' };
    }
    if (args.action) {
      itemWhere.action = args.action;
    }
    const hasItemFilter = Object.keys(itemWhere).length > 0;

    const runs = await prisma.sfTaskSyncRun.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take,
      include: {
        items: {
          where: hasItemFilter ? itemWhere : undefined,
          orderBy: [{ action: 'asc' }, { companyName: 'asc' }],
        },
      },
    });

    if (runs.length === 0) {
      console.log('Aucun run de synchronisation SF trouvé pour ces critères.');
      return;
    }

    if (args.format === 'json') {
      console.log(JSON.stringify(runs, null, 2));
      return;
    }

    if (args.format === 'csv') {
      const header = [
        'runId',
        'trigger',
        'startedAt',
        'finishedAt',
        'dryRun',
        'recoJobId',
        'generationId',
        'companyName',
        'action',
        'reason',
        'sfTaskId',
        'ownerEmail',
        'scoreBefore',
        'scoreAfter',
        'potentielBefore',
        'potentielAfter',
        'caYBefore',
        'caYAfter',
        'caYMinus1Before',
        'caYMinus1After',
      ];
      const esc = (v: string | number | boolean | null | undefined): string => {
        const s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [header.join(',')];
      for (const run of runs) {
        for (const it of run.items) {
          lines.push(
            [
              run.id,
              run.trigger,
              run.startedAt.toISOString(),
              run.finishedAt?.toISOString() ?? '',
              run.dryRun,
              run.recoJobId ?? '',
              run.productScoreGenerationId ?? '',
              it.companyName,
              it.action,
              it.reason ?? '',
              it.sfTaskId ?? '',
              it.ownerEmail ?? '',
              it.scoreBefore ?? '',
              it.scoreAfter ?? '',
              dec(it.potentielBefore) ?? '',
              dec(it.potentielAfter) ?? '',
              dec(it.caYBefore) ?? '',
              dec(it.caYAfter) ?? '',
              dec(it.caYMinus1Before) ?? '',
              dec(it.caYMinus1After) ?? '',
            ]
              .map(esc)
              .join(','),
          );
        }
      }
      console.log(lines.join('\n'));
      return;
    }

    // Format table (défaut)
    for (const run of runs) {
      const durMs =
        run.finishedAt && run.startedAt
          ? run.finishedAt.getTime() - run.startedAt.getTime()
          : null;
      console.log('');
      console.log(
        `━━ Run ${run.id} [${run.trigger}]${run.dryRun ? ' (DRY-RUN)' : ''} ` +
          `— ${run.startedAt.toISOString()}` +
          (durMs != null ? ` (${(durMs / 1000).toFixed(1)} s)` : ''),
      );
      console.log(
        `   génération=${run.productScoreGenerationId ?? '—'}` +
          (run.recoJobId ? ` recoJob=${run.recoJobId}` : '') +
          ` session=${run.sessionId}`,
      );
      console.log(
        `   exposants=${run.exhibitorCount} | créées=${run.created} ` +
          `maj=${run.updated} inchangées=${run.unchanged} ignorées=${run.skipped}`,
      );

      if (run.items.length === 0) {
        console.log('   (aucun détail exposant pour ce filtre)');
        continue;
      }

      console.log('');
      console.log(
        `   ${pad('EXPOSANT', 32)} ${pad('ACTION', 10)} ${pad('SCORE', 9)} ` +
          `${pad('CA_Y', 14)} ${pad('OWNER', 26)} DÉTAIL`,
      );
      for (const it of run.items) {
        const score = diffCell(it.scoreBefore, it.scoreAfter);
        const caY = diffCell(dec(it.caYBefore), dec(it.caYAfter));
        const detail =
          it.action === 'skipped'
            ? (it.reason ?? '')
            : it.sfTaskId
              ? `[${it.sfTaskId}]`
              : '';
        console.log(
          `   ${pad(it.companyName.slice(0, 31), 32)} ${pad(it.action, 10)} ` +
            `${pad(score, 9)} ${pad(caY, 14)} ` +
            `${pad((it.ownerEmail ?? '—').slice(0, 25), 26)} ${detail}`,
        );
      }
    }
    console.log('');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
