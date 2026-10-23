import { Prisma, type PrismaClient } from '@prisma/client';
import type { SalesforceTaskVasNumericFields } from './salesforce-task-vas-fields';
import type {
  UpdateSFTasksLifecycleExhibitorResult,
  UpdateSFTasksLifecycleResult,
} from './sf-tasks.service';

/** Origine d'un run de synchronisation des tâches Salesforce. */
export type SfTaskSyncTrigger = 'CRON' | 'AUTO' | 'CLI';

export type SfTaskSyncRunMeta = {
  trigger: SfTaskSyncTrigger;
  /** RecoJob déclencheur (auto-sync) ; null/absent pour les runs CLI. */
  recoJobId?: string | null;
  productScoreGenerationId?: string | null;
  sessionId: string;
  dryRun: boolean;
  /** Début du run (sinon `now`). */
  startedAt?: Date;
};

function toDecimal(n: number | undefined): Prisma.Decimal | null {
  if (n == null || !Number.isFinite(n)) {
    return null;
  }
  return new Prisma.Decimal(n);
}

function vasBefore(
  vas: SalesforceTaskVasNumericFields | undefined,
): Pick<
  Prisma.SfTaskSyncRunItemCreateManyRunInput,
  'scoreBefore' | 'potentielBefore' | 'caYBefore' | 'caYMinus1Before'
> {
  return {
    scoreBefore: vas?.score ?? null,
    potentielBefore: toDecimal(vas?.potentielVas),
    caYBefore: toDecimal(vas?.caVasY),
    caYMinus1Before: toDecimal(vas?.caVasYMinus1),
  };
}

function vasAfter(
  vas: SalesforceTaskVasNumericFields | undefined,
): Pick<
  Prisma.SfTaskSyncRunItemCreateManyRunInput,
  'scoreAfter' | 'potentielAfter' | 'caYAfter' | 'caYMinus1After'
> {
  return {
    scoreAfter: vas?.score ?? null,
    potentielAfter: toDecimal(vas?.potentielVas),
    caYAfter: toDecimal(vas?.caVasY),
    caYMinus1After: toDecimal(vas?.caVasYMinus1),
  };
}

function toItemCreate(
  e: UpdateSFTasksLifecycleExhibitorResult,
): Prisma.SfTaskSyncRunItemCreateManyRunInput {
  const gen = e.generationsCompared;
  return {
    exhibitorId: e.exhibitorId,
    companyName: e.companyName,
    action: e.action,
    reason: e.reason ?? null,
    sfTaskId: e.sfTaskId ?? null,
    ownerEmail: e.ownerEmail ?? null,
    statutBefore: e.statutBefore ?? null,
    statutAfter: e.statutAfter ?? null,
    curGenerationId: gen?.[0] ?? null,
    prevGenerationId: gen?.[1] ?? null,
    ...vasBefore(e.vasBefore),
    ...vasAfter(e.vasAfter),
    sfPayload:
      e.sfPayload == null
        ? Prisma.DbNull
        : (e.sfPayload as Prisma.InputJsonValue),
  };
}

/**
 * Persiste un run de synchronisation des tâches Salesforce et son détail par
 * exposant (journal d'audit a posteriori). Ne lève jamais : un échec de
 * journalisation ne doit pas faire échouer la synchro elle-même.
 *
 * Retourne l'id du run créé, ou `null` en cas d'échec d'écriture.
 */
export async function persistSfTaskSyncRun(
  prisma: PrismaClient,
  meta: SfTaskSyncRunMeta,
  result: UpdateSFTasksLifecycleResult,
  finishedAt: Date = new Date(),
): Promise<string | null> {
  try {
    const run = await prisma.sfTaskSyncRun.create({
      data: {
        trigger: meta.trigger,
        recoJobId: meta.recoJobId ?? null,
        productScoreGenerationId: meta.productScoreGenerationId ?? null,
        sessionId: meta.sessionId,
        dryRun: meta.dryRun,
        exhibitorCount: result.exhibitorCount,
        created: result.summary.created,
        updated: result.summary.updated,
        unchanged: result.summary.unchanged,
        skipped: result.summary.skipped,
        ...(meta.startedAt ? { startedAt: meta.startedAt } : {}),
        finishedAt,
        items: {
          createMany: { data: result.exhibitors.map(toItemCreate) },
        },
      },
    });
    return run.id;
  } catch {
    return null;
  }
}
