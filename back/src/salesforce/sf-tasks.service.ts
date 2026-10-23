import type {
  Exhibitor,
  ExhibitorPrio,
  PrismaClient,
  TacheSF,
} from '@prisma/client';
import {
  getExhibitorSnapshot,
  getLatestProductScoreGenerationId,
  listEligibleExhibitorIdsForLatestGeneration,
  loadSnapshotsByExhibitorForGeneration,
  type RecoSnapshotItem,
} from '../recommendations/product-score-generation.repository';
import type { SfTasksLifecycleLogger } from './sf-tasks-lifecycle-logger';
import type { ExhibitorCatalogService } from '../graphql-api/exhibitor-catalog.service';
import type { ExhibitorScoredProductService } from '../graphql-api/exhibitor-scored-product.service';
import type { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import {
  createRichSalesforceTask,
  type CreateRichSalesforceTaskDeps,
} from './create-rich-salesforce-task';
import type {
  SalesforceTaskRecord,
  SalesforceTaskUpdateInput,
} from './salesforce.service';
import {
  buildDryRunSfTaskId,
  isDryRunSfTaskId,
  SF_TASK_STATUS_DRY_RUN,
} from './sf-task-dry-run-id';
import {
  resolveSalesforceTaskOwnerEmailFromExhibitor,
  type ExhibitorForSalesforceTaskOwner,
} from '../lib/exhibitor-salesforce-owner';
import {
  defaultSessionIdFromEnv,
  defaultSessionLabelFromEnv,
} from '../lib/current-datalake-session';
import {
  buildSalesforceTaskVasCreatePayload,
  buildSalesforceTaskVasUpdatePatch,
  buildTacheSfVasColumns,
  buildVasNumericFieldsFromExhibitorPrio,
  haveVasNumericFieldsChanged,
  readVasNumericFieldsFromTache,
  SF_TASK_STATUT_VAS_DEFAULT,
  SF_TASK_STATUS_DEFAULT,
  type SalesforceTaskVasNumericFields,
} from './salesforce-task-vas-fields';
import {
  isSfTaskVasStatusEditable,
  mapStatutVasToExhibitorSfStatus,
} from './sf-statut-vas-mapping';

/** Statut Task SF considéré « modifiable » par le cycle de vie (org FR). */
const SF_TASK_EXHIBITOR_INCLUDE = {
  salesperson: { select: { email: true } },
  secondarySalesperson: { select: { email: true } },
} as const;

export type ExhibitorForSfTask = Exhibitor & ExhibitorForSalesforceTaskOwner;

export const SF_TASK_STATUS_EDITABLE = SF_TASK_STATUS_DEFAULT;
export { SF_TASK_STATUS_DRY_RUN };

export type UpdateSFTasksLifecycleParams = {
  exhibitorCompanyName?: string | null;
  sessionId?: string;
  dryRun?: boolean;
  /** Journalisation progression (CLI). */
  logger?: SfTasksLifecycleLogger;
  /** Log un exposant sur N (défaut : 1 si ≤50 exposants, sinon 10). */
  logEvery?: number;
  /**
   * Debug/sécurité : limite le nombre d'exposants traités aux `limit` premiers
   * (ex. 1 pour ne créer que la première tâche et observer le résultat). `null`/absent
   * = pas de limite.
   */
  limit?: number | null;
};

export type SfTaskLifecycleRunContext = {
  latestGenId: string | null;
  currentSnapshotsByExhibitorId: Map<string, RecoSnapshotItem[]>;
  existingTacheByExhibitorId: Map<string, TacheSF>;
  prioByCompanyName: Map<string, ExhibitorPrio>;
};

export async function buildSfTaskLifecycleRunContext(
  prisma: PrismaClient,
  exhibitorIds: string[],
  sessionId: string = defaultSessionIdFromEnv(),
): Promise<SfTaskLifecycleRunContext> {
  const latestGenId = await getLatestProductScoreGenerationId(
    prisma,
    sessionId,
  );

  const currentSnapshotsByExhibitorId = latestGenId
    ? await loadSnapshotsByExhibitorForGeneration(prisma, latestGenId)
    : new Map<string, RecoSnapshotItem[]>();

  const existingRows =
    exhibitorIds.length > 0
      ? await prisma.tacheSF.findMany({
          where: { exhibitorId: { in: exhibitorIds } },
        })
      : [];

  const existingTacheByExhibitorId = new Map(
    existingRows.map((t) => [t.exhibitorId, t] as const),
  );

  const exhibitors =
    exhibitorIds.length > 0
      ? await prisma.exhibitor.findMany({
          where: { id: { in: exhibitorIds } },
          select: { companyName: true },
        })
      : [];
  const companyNames = [
    ...new Set(
      exhibitors
        .map((e) => e.companyName.trim())
        .filter((name) => name.length > 0),
    ),
  ];
  const prioRows =
    companyNames.length > 0
      ? await prisma.exhibitorPrio.findMany({
          where: {
            sessionId: sessionId.trim(),
            companyName: { in: companyNames },
          },
        })
      : [];
  const prioByCompanyName = new Map(
    prioRows.map((p) => [p.companyName.trim(), p] as const),
  );

  return {
    latestGenId,
    currentSnapshotsByExhibitorId,
    existingTacheByExhibitorId,
    prioByCompanyName,
  };
}

async function resolveExhibitorPrioForLifecycle(
  prisma: PrismaClient,
  exhibitor: ExhibitorForSfTask,
  runContext: SfTaskLifecycleRunContext | undefined,
  sessionId: string,
): Promise<ExhibitorPrio | null> {
  const trimmed = exhibitor.companyName.trim();
  if (runContext) {
    return runContext.prioByCompanyName.get(trimmed) ?? null;
  }
  return loadExhibitorPrioForSessionId(
    prisma,
    exhibitor.companyName,
    sessionId,
  );
}

export type UpdateSFTasksLifecycleExhibitorResult = {
  action: 'created' | 'updated' | 'unchanged' | 'skipped';
  reason?: string;
  exhibitorId: string;
  companyName: string;
  sfTaskId?: string;
  status?: string;
  generationsCompared?: [string | null, string | null];
  /** Audit a posteriori : commercial owner résolu pour la tâche. */
  ownerEmail?: string | null;
  /** Audit : statut VAS observé avant ce run (dernier statut synchronisé). */
  statutBefore?: string | null;
  /** Audit : statut VAS observé après ce run (statut courant lu sur SF). */
  statutAfter?: string | null;
  /** Audit : valeurs VAS persistées avant ce run (TacheSF.lastVas*). */
  vasBefore?: SalesforceTaskVasNumericFields;
  /** Audit : valeurs VAS courantes (priorisation), écrites/à écrire. */
  vasAfter?: SalesforceTaskVasNumericFields;
  /** Audit : payload VAS transmis à Salesforce (create/update) ; null si aucun écrit. */
  sfPayload?: Record<string, unknown> | null;
};

export type UpdateSFTasksLifecycleResult = {
  dryRun: boolean;
  exhibitorCount: number;
  summary: {
    created: number;
    updated: number;
    unchanged: number;
    skipped: number;
  };
  exhibitors: UpdateSFTasksLifecycleExhibitorResult[];
};

export type SfTasksLifecycleDeps = {
  prisma: PrismaClient;
  exhibitors: Pick<ExhibitorCatalogService, 'findByCompanyName'>;
  scored: Pick<ExhibitorScoredProductService, 'listAllForExhibitor'>;
  datalake: Pick<
    DatalakeSqlService,
    | 'getSalesforceUserIdByEmail'
    | 'getSalesforceAccountIdByCompanyName'
    | 'getSalesforceOpportunityIdByCompanyName'
  >;
  salesforce: {
    getTask: (id: string) => Promise<SalesforceTaskRecord>;
    updateTask: (
      id: string,
      patch: SalesforceTaskUpdateInput,
    ) => Promise<{ success: boolean }>;
  };
  fetchImpl?: typeof fetch;
};

function loadExhibitorPrioForSessionId(
  prisma: PrismaClient,
  companyName: string,
  sessionId: string,
): Promise<ExhibitorPrio | null> {
  const trimmed = companyName.trim();
  const sid = sessionId.trim();
  if (!trimmed || !sid) {
    return Promise.resolve(null);
  }
  return prisma.exhibitorPrio.findFirst({
    where: {
      sessionId: sid,
      companyName: trimmed,
    },
  });
}

async function resolveDataLakeSessionLabel(
  prisma: PrismaClient,
  sessionId: string,
): Promise<string> {
  const row = await prisma.expoSession.findUnique({
    where: { id: sessionId.trim() },
    select: { dataLakeSessionLabel: true },
  });
  return row?.dataLakeSessionLabel?.trim() || defaultSessionLabelFromEnv();
}

/**
 * Synchronise `Exhibitor.sfStatus` (colonne « Statut VAS » du front) à partir du
 * champ `Statut_VAS__c` de la tâche Salesforce. Valeur non représentée → `null`.
 */
async function syncExhibitorSfStatusFromTask(
  prisma: PrismaClient,
  exhibitorId: string,
  statutVas: string | null | undefined,
): Promise<void> {
  await prisma.exhibitor.update({
    where: { id: exhibitorId },
    data: { sfStatus: mapStatutVasToExhibitorSfStatus(statutVas) },
  });
}

function emptySummary(): UpdateSFTasksLifecycleResult['summary'] {
  return { created: 0, updated: 0, unchanged: 0, skipped: 0 };
}

function bumpSummary(
  summary: UpdateSFTasksLifecycleResult['summary'],
  action: UpdateSFTasksLifecycleExhibitorResult['action'],
): void {
  summary[action] += 1;
}

function storedTaskStatusLabel(
  statutVas: string | null | undefined,
  fallback: string,
): string {
  const trimmed = statutVas?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function fmtVasNum(n: number | undefined): string {
  return n == null ? '∅' : String(n);
}

/**
 * Diff VAS lisible pour les logs : `Score 12→8, CA_Y 1500→1800` (update) ou
 * `Score=8, CA_Y=1800` (création, sans valeur antérieure). Chaîne vide si rien à montrer.
 */
function formatVasDiffForLog(
  before: SalesforceTaskVasNumericFields | undefined,
  after: SalesforceTaskVasNumericFields | undefined,
): string {
  if (!after) {
    return '';
  }
  const labels: Array<[keyof SalesforceTaskVasNumericFields, string]> = [
    ['score', 'Score'],
    ['potentielVas', 'Pot'],
    ['caVasY', 'CA_Y'],
    ['caVasYMinus1', 'CA_Y-1'],
  ];
  const parts: string[] = [];
  for (const [key, label] of labels) {
    const a = after[key];
    const b = before?.[key];
    if (a == null && b == null) {
      continue;
    }
    if (before && b !== a) {
      parts.push(`${label} ${fmtVasNum(b)}→${fmtVasNum(a)}`);
    } else if (!before && a != null) {
      parts.push(`${label}=${fmtVasNum(a)}`);
    }
  }
  return parts.length ? ` (${parts.join(', ')})` : '';
}

async function resolveExhibitors(
  deps: SfTasksLifecycleDeps,
  exhibitorCompanyName: string | null | undefined,
  sessionId: string,
): Promise<ExhibitorForSfTask[]> {
  const name = exhibitorCompanyName?.trim();
  if (name) {
    // `deleted: false` exclut les doublons SF marqués « à supprimer » (sinon un homonyme
    // fantôme fait échouer la résolution ci-dessous avec « plusieurs exposants trouvés »).
    const matches = await deps.prisma.exhibitor.findMany({
      where: { companyName: name, sessionId, deleted: false },
      include: SF_TASK_EXHIBITOR_INCLUDE,
    });
    if (matches.length === 0) {
      throw new Error(`Aucun exposant trouvé pour « ${name} »`);
    }
    if (matches.length > 1) {
      throw new Error(
        `Plusieurs exposants trouvés pour « ${name} » (${matches.length})`,
      );
    }
    return matches;
  }
  const ids = await listEligibleExhibitorIdsForLatestGeneration(
    deps.prisma,
    sessionId,
  );
  if (ids.length === 0) {
    return [];
  }
  return deps.prisma.exhibitor.findMany({
    where: { id: { in: ids } },
    orderBy: { companyName: 'asc' },
    include: SF_TASK_EXHIBITOR_INCLUDE,
  });
}

export async function processExhibitorSfTaskLifecycle(
  deps: SfTasksLifecycleDeps,
  exhibitor: ExhibitorForSfTask,
  params: UpdateSFTasksLifecycleParams,
  runContext?: SfTaskLifecycleRunContext,
): Promise<UpdateSFTasksLifecycleExhibitorResult> {
  const dryRun = params.dryRun === true;
  const base = {
    exhibitorId: exhibitor.id,
    companyName: exhibitor.companyName,
  };

  const salesRepEmail = resolveSalesforceTaskOwnerEmailFromExhibitor(exhibitor);
  if (!salesRepEmail) {
    return {
      ...base,
      action: 'skipped',
      reason:
        'Commercial assigné à la tâche introuvable (référent Comexposium ou owner SF)',
    };
  }

  const sessionId =
    exhibitor.sessionId?.trim() ||
    params.sessionId?.trim() ||
    defaultSessionIdFromEnv();
  const dataLakeSessionLabel = await resolveDataLakeSessionLabel(
    deps.prisma,
    sessionId,
  );

  let latestGenId: string | null;
  let currentSnapshot: RecoSnapshotItem[];
  let existingTache: TacheSF | null;

  if (runContext) {
    latestGenId = runContext.latestGenId;
    currentSnapshot =
      runContext.currentSnapshotsByExhibitorId.get(exhibitor.id) ?? [];
    existingTache =
      runContext.existingTacheByExhibitorId.get(exhibitor.id) ?? null;
  } else {
    latestGenId = await getLatestProductScoreGenerationId(
      deps.prisma,
      sessionId,
    );
    currentSnapshot =
      latestGenId != null
        ? await getExhibitorSnapshot(deps.prisma, latestGenId, exhibitor.id)
        : [];
    existingTache = await deps.prisma.tacheSF.findUnique({
      where: { exhibitorId: exhibitor.id },
    });
  }

  const prioRow = await resolveExhibitorPrioForLifecycle(
    deps.prisma,
    exhibitor,
    runContext,
    sessionId,
  );
  const currentVasFields = buildVasNumericFieldsFromExhibitorPrio(prioRow);
  const vasFieldsChanged =
    existingTache != null &&
    haveVasNumericFieldsChanged(currentVasFields, existingTache);

  const generationsCompared: [string | null, string | null] = [
    latestGenId,
    null,
  ];

  let taskStatusLabel: string | undefined;
  let statutVasLabel: string | undefined;

  if (existingTache && !dryRun && !isDryRunSfTaskId(existingTache.sfTaskId)) {
    try {
      const sfTask = await deps.salesforce.getTask(existingTache.sfTaskId);
      statutVasLabel = sfTask.Statut_VAS__c?.trim() || undefined;
      taskStatusLabel = storedTaskStatusLabel(
        sfTask.Statut_VAS__c,
        existingTache.status,
      );
      await deps.prisma.tacheSF.update({
        where: { id: existingTache.id },
        data: { status: taskStatusLabel },
      });
      await syncExhibitorSfStatusFromTask(
        deps.prisma,
        exhibitor.id,
        sfTask.Statut_VAS__c,
      );
    } catch (err) {
      taskStatusLabel = existingTache.status;
      params.logger?.warn?.(
        `[sf-tasks] ${exhibitor.companyName} : lecture statut SF impossible (${existingTache.sfTaskId}) — statut local « ${taskStatusLabel} » conservé (${String(err)})`,
      );
    }
  } else if (existingTache) {
    taskStatusLabel = existingTache.status;
  }

  if (!existingTache) {
    // Pas de tâche existante : on CRÉE dès qu'il y a une reco courante (indépendamment
    // des champs VAS persistés, absents sur une nouvelle tâche).
    if (currentSnapshot.length === 0) {
      return {
        ...base,
        action: 'skipped',
        reason: 'Aucune recommandation dans la dernière génération',
        generationsCompared,
      };
    }

    if (!latestGenId) {
      return {
        ...base,
        action: 'skipped',
        reason: 'Aucune ProductScoreGeneration en base',
        generationsCompared,
      };
    }

    if (dryRun) {
      const drySfTaskId = buildDryRunSfTaskId();
      await deps.prisma.tacheSF.create({
        data: {
          exhibitorId: exhibitor.id,
          sfTaskId: drySfTaskId,
          status: SF_TASK_STATUS_DRY_RUN,
          firstProductScoreGenerationId: latestGenId,
          lastProductScoreGenerationId: latestGenId,
          ...buildTacheSfVasColumns(currentVasFields),
        },
      });
      return {
        ...base,
        action: 'created',
        sfTaskId: drySfTaskId,
        status: SF_TASK_STATUS_DRY_RUN,
        generationsCompared,
      };
    }

    const richDeps: CreateRichSalesforceTaskDeps = {
      exhibitors: deps.exhibitors,
      scored: deps.scored,
      datalake: deps.datalake,
      loadExhibitorPrio: (companyName, sid) =>
        loadExhibitorPrioForSessionId(deps.prisma, companyName, sid),
      fetchImpl: deps.fetchImpl,
    };
    const created = await createRichSalesforceTask(richDeps, {
      exhibitorCompanyName: exhibitor.companyName,
      salesRepEmail,
      dataLakeSession: dataLakeSessionLabel,
      sessionId,
      dryRun: false,
      productScoreGenerationId: latestGenId,
    });

    if (!created.taskId) {
      return {
        ...base,
        action: 'skipped',
        reason: 'Création Salesforce sans identifiant de tâche',
        generationsCompared,
      };
    }

    let status = SF_TASK_STATUT_VAS_DEFAULT;
    try {
      const sfTask = await deps.salesforce.getTask(created.taskId);
      status = storedTaskStatusLabel(
        sfTask.Statut_VAS__c,
        SF_TASK_STATUT_VAS_DEFAULT,
      );
      statutVasLabel = sfTask.Statut_VAS__c?.trim() || undefined;
      await syncExhibitorSfStatusFromTask(
        deps.prisma,
        exhibitor.id,
        sfTask.Statut_VAS__c,
      );
    } catch (err) {
      params.logger?.warn?.(
        `[sf-tasks] ${exhibitor.companyName} : tâche créée ${created.taskId} mais relecture SF impossible — statut VAS « ${SF_TASK_STATUT_VAS_DEFAULT} » présumé (${String(err)})`,
      );
    }

    await deps.prisma.tacheSF.create({
      data: {
        exhibitorId: exhibitor.id,
        sfTaskId: created.taskId,
        status,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        ...buildTacheSfVasColumns(currentVasFields),
      },
    });

    return {
      ...base,
      action: 'created',
      sfTaskId: created.taskId,
      status,
      generationsCompared,
    };
  }

  const status = taskStatusLabel ?? existingTache.status;
  const vasStatusForEditCheck =
    statutVasLabel ?? taskStatusLabel ?? existingTache.status;

  if (
    !dryRun &&
    isDryRunSfTaskId(existingTache.sfTaskId) &&
    vasFieldsChanged &&
    currentSnapshot.length > 0 &&
    latestGenId
  ) {
    const richDeps: CreateRichSalesforceTaskDeps = {
      exhibitors: deps.exhibitors,
      scored: deps.scored,
      datalake: deps.datalake,
      loadExhibitorPrio: (companyName, sid) =>
        loadExhibitorPrioForSessionId(deps.prisma, companyName, sid),
      fetchImpl: deps.fetchImpl,
    };
    const promoted = await createRichSalesforceTask(richDeps, {
      exhibitorCompanyName: exhibitor.companyName,
      salesRepEmail,
      dataLakeSession: dataLakeSessionLabel,
      sessionId,
      dryRun: false,
      productScoreGenerationId: latestGenId,
    });
    if (!promoted.taskId) {
      return {
        ...base,
        action: 'skipped',
        reason: 'Promotion dry-run : création Salesforce sans identifiant',
        sfTaskId: existingTache.sfTaskId,
        status,
        generationsCompared,
      };
    }
    let promotedStatus = SF_TASK_STATUT_VAS_DEFAULT;
    try {
      const sfTask = await deps.salesforce.getTask(promoted.taskId);
      promotedStatus = storedTaskStatusLabel(
        sfTask.Statut_VAS__c,
        SF_TASK_STATUT_VAS_DEFAULT,
      );
      await syncExhibitorSfStatusFromTask(
        deps.prisma,
        exhibitor.id,
        sfTask.Statut_VAS__c,
      );
    } catch (err) {
      params.logger?.warn?.(
        `[sf-tasks] ${exhibitor.companyName} : tâche promue ${promoted.taskId} mais relecture SF impossible — statut VAS « ${SF_TASK_STATUT_VAS_DEFAULT} » présumé (${String(err)})`,
      );
    }
    await deps.prisma.tacheSF.update({
      where: { id: existingTache.id },
      data: {
        sfTaskId: promoted.taskId,
        status: promotedStatus,
        lastProductScoreGenerationId: latestGenId,
        ...buildTacheSfVasColumns(currentVasFields),
      },
    });
    return {
      ...base,
      action: 'updated',
      sfTaskId: promoted.taskId,
      status: promotedStatus,
      generationsCompared,
    };
  }

  if (
    !isDryRunSfTaskId(existingTache.sfTaskId) &&
    !isSfTaskVasStatusEditable(vasStatusForEditCheck)
  ) {
    return {
      ...base,
      action: 'skipped',
      reason: `Tâche Salesforce non modifiable (statut VAS « ${status} »)`,
      sfTaskId: existingTache.sfTaskId,
      status,
      generationsCompared,
    };
  }

  if (!vasFieldsChanged) {
    return {
      ...base,
      action: 'unchanged',
      sfTaskId: existingTache.sfTaskId,
      status,
      generationsCompared,
    };
  }

  if (currentSnapshot.length === 0) {
    return {
      ...base,
      action: 'skipped',
      reason: 'Aucune recommandation dans la dernière génération',
      sfTaskId: existingTache.sfTaskId,
      status,
      generationsCompared,
    };
  }

  if (dryRun) {
    if (latestGenId) {
      await deps.prisma.tacheSF.update({
        where: { id: existingTache.id },
        data: {
          lastProductScoreGenerationId: latestGenId,
          ...buildTacheSfVasColumns(currentVasFields),
        },
      });
    }
    return {
      ...base,
      action: 'updated',
      sfTaskId: existingTache.sfTaskId,
      status,
      generationsCompared,
    };
  }

  // Description (« Commentaires ») non mise à jour : laissée à la saisie du
  // commercial. On ne rafraîchit que les champs VAS numériques (Score, CA…).
  await deps.salesforce.updateTask(
    existingTache.sfTaskId,
    buildSalesforceTaskVasUpdatePatch(prioRow),
  );
  if (latestGenId) {
    await deps.prisma.tacheSF.update({
      where: { id: existingTache.id },
      data: {
        lastProductScoreGenerationId: latestGenId,
        ...buildTacheSfVasColumns(currentVasFields),
      },
    });
  }

  return {
    ...base,
    action: 'updated',
    sfTaskId: existingTache.sfTaskId,
    status,
    generationsCompared,
  };
}

export async function updateSFTasksLifecycle(
  deps: SfTasksLifecycleDeps,
  params: UpdateSFTasksLifecycleParams,
): Promise<UpdateSFTasksLifecycleResult> {
  const dryRun = params.dryRun === true;
  const logger = params.logger;
  const startedAt = Date.now();

  logger?.info(
    `[sf-tasks] démarrage${dryRun ? ' (dry-run, sans Salesforce ni datalake)' : ''}…`,
  );

  const sessionId = params.sessionId?.trim() || defaultSessionIdFromEnv();
  const allExhibitors = await resolveExhibitors(
    deps,
    params.exhibitorCompanyName,
    sessionId,
  );
  const limited =
    params.limit != null &&
    params.limit > 0 &&
    allExhibitors.length > params.limit;
  const exhibitors = limited
    ? allExhibitors.slice(0, params.limit as number)
    : allExhibitors;
  logger?.info(
    limited
      ? `[sf-tasks] ${exhibitors.length}/${allExhibitors.length} exposant(s) à traiter (limite debug SF_TASK_SYNC_LIMIT=${params.limit})`
      : `[sf-tasks] ${exhibitors.length} exposant(s) à traiter`,
  );

  if (exhibitors.length === 0) {
    logger?.warn?.(
      '[sf-tasks] aucun exposant éligible (import recommandations + email commercial requis)',
    );
    return {
      dryRun,
      exhibitorCount: 0,
      summary: emptySummary(),
      exhibitors: [],
    };
  }

  const runContext = await buildSfTaskLifecycleRunContext(
    deps.prisma,
    exhibitors.map((e) => e.id),
    sessionId,
  );
  logger?.info(
    `[sf-tasks] génération courante=${runContext.latestGenId ?? '—'} ; ${runContext.existingTacheByExhibitorId.size} tâche(s) déjà en base`,
  );

  const logEvery =
    params.logEvery ??
    (exhibitors.length > 50 ? 10 : exhibitors.length > 10 ? 5 : 1);

  const summary = emptySummary();
  const results: UpdateSFTasksLifecycleExhibitorResult[] = [];

  for (let i = 0; i < exhibitors.length; i++) {
    const exhibitor = exhibitors[i];
    const stepStartedAt = Date.now();
    let result: UpdateSFTasksLifecycleExhibitorResult;
    try {
      result = await processExhibitorSfTaskLifecycle(
        deps,
        exhibitor,
        params,
        runContext,
      );
    } catch (err) {
      // Isolation : une erreur sur un exposant ne doit pas interrompre le lot
      // (run nocturne non surveillé). On marque « skipped » et on continue.
      result = {
        exhibitorId: exhibitor.id,
        companyName: exhibitor.companyName,
        action: 'skipped',
        reason: `Erreur traitement : ${String(err)}`,
      };
      logger?.warn?.(
        `[sf-tasks] ${exhibitor.companyName} → erreur isolée, exposant ignoré : ${String(err)}`,
      );
    }
    // Enrichissement audit (centralisé : runContext porte déjà owner / prio / TacheSF).
    const auditOwnerEmail =
      resolveSalesforceTaskOwnerEmailFromExhibitor(exhibitor);
    const auditExistingTache =
      runContext.existingTacheByExhibitorId.get(exhibitor.id) ?? null;
    const auditPrio =
      runContext.prioByCompanyName.get(exhibitor.companyName.trim()) ?? null;
    const vasAfter = buildVasNumericFieldsFromExhibitorPrio(auditPrio);
    const vasBefore = auditExistingTache
      ? readVasNumericFieldsFromTache(auditExistingTache)
      : undefined;
    const sfPayload: Record<string, unknown> | null =
      result.action === 'created'
        ? buildSalesforceTaskVasCreatePayload(auditPrio)
        : result.action === 'updated'
          ? buildSalesforceTaskVasUpdatePatch(auditPrio)
          : null;
    results.push({
      ...result,
      ownerEmail: auditOwnerEmail,
      // Statut VAS : avant = dernier statut synchronisé (TacheSF.status), après = result.status
      // (statut courant lu sur SF pendant le run). Égaux quand le commercial n'a rien changé.
      statutBefore: auditExistingTache?.status ?? null,
      statutAfter: result.status ?? null,
      vasBefore,
      vasAfter,
      sfPayload,
    });
    bumpSummary(summary, result.action);

    // Exhaustif sauf `unchanged` (potentiellement nombreux) qui reste échantillonné
    // dans les logs — mais reste intégralement capté en base (SfTaskSyncRunItem).
    const shouldLog =
      result.action !== 'unchanged' ||
      i === 0 ||
      i === exhibitors.length - 1 ||
      (i + 1) % logEvery === 0;
    if (logger && shouldLog) {
      const reasonSuffix = result.reason ? ` — ${result.reason}` : '';
      const sfSuffix = result.sfTaskId ? ` [${result.sfTaskId}]` : '';
      const ownerSuffix = auditOwnerEmail ? ` owner=${auditOwnerEmail}` : '';
      const diffSuffix =
        result.action === 'created' || result.action === 'updated'
          ? formatVasDiffForLog(vasBefore, vasAfter)
          : '';
      logger.info(
        `[sf-tasks] [${i + 1}/${exhibitors.length}] ${exhibitor.companyName} → ${result.action}${sfSuffix}${ownerSuffix}${diffSuffix}${reasonSuffix} (${Date.now() - stepStartedAt} ms)`,
      );
    }
  }

  const elapsedMs = Date.now() - startedAt;
  logger?.info(
    `[sf-tasks] terminé en ${(elapsedMs / 1000).toFixed(1)} s — créées=${summary.created} mises à jour=${summary.updated} inchangées=${summary.unchanged} ignorées=${summary.skipped}`,
  );

  return {
    dryRun,
    exhibitorCount: results.length,
    summary,
    exhibitors: results,
  };
}
