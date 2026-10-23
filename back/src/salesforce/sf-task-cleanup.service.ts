import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { listEligibleExhibitorIdsForLatestGeneration } from '../recommendations/product-score-generation.repository';
import { parseSalesforceConfig } from './salesforce.config';
import {
  SalesforceService,
  SF_BULK_BATCH_SIZE,
  type SalesforceTaskAuditRecord,
} from './salesforce.service';
import { isDryRunSfTaskId } from './sf-task-dry-run-id';
import { parseSfTaskSyncConfig } from './sf-task-sync.config';
import {
  isSfTaskStatusEditable,
  SF_TASK_STATUT_VAS_DEFAULT,
} from './salesforce-task-vas-fields';

/** Ce que l'activation du drapeau produira au prochain recalcul (compté en base, sans Salesforce). */
export type SfTaskSyncPreview = {
  sessionId: string;
  enabled: boolean;
  salesforceConfigured: boolean;
  /** Exposants du dernier calcul ayant un commercial rattaché (le périmètre de la synchro). */
  eligibleExhibitorCount: number;
  /** Exposants éligibles sans tâche : autant de tâches créées au prochain recalcul. */
  tasksToCreate: number;
  /** Exposants éligibles ayant déjà une tâche : mise à jour, pas création. */
  tasksToUpdate: number;
  /** Toutes les tâches connues pour ce salon, éligibles ou non. */
  existingTaskCount: number;
};

export type SfTaskStatusCount = { status: string; count: number };

/** Inventaire réel côté Salesforce avant suppression. */
export type SfTaskDeletionPreview = {
  sessionId: string;
  salesforceConfigured: boolean;
  /** `SF_TASK_SYNC_DRY_RUN` : la suppression sera simulée, rien ne partira de Salesforce. */
  dryRun: boolean;
  syncEnabled: boolean;
  /** Tâches connues en base pour ce salon (hors tâches simulées en dry-run). */
  localTaskCount: number;
  /** Retrouvées dans Salesforce. */
  presentInSalesforce: number;
  /** Connues en base mais absentes de Salesforce (déjà supprimées à la main). */
  alreadyAbsent: number;
  /** Supprimables : créées par l'utilisateur d'intégration VAS. */
  deletable: number;
  /** Créées par quelqu'un d'autre : jamais supprimées, quoi qu'il arrive. */
  foreign: number;
  /** Parmi les supprimables, celles qu'un commercial a déjà travaillées. */
  handledBySalesRep: number;
  byStatus: SfTaskStatusCount[];
};

/** Salon retiré de l'app conservant des tâches Salesforce vivantes. */
export type SessionSfTaskSummary = {
  sessionId: string;
  displayName: string;
  taskCount: number;
};

/** État d'un run de suppression, pollé par le front pour la barre de progression. */
export type SfTaskDeletionJob = {
  id: string;
  sessionId: string;
  status: string;
  /** Simulation : `deleted` compte ce qui AURAIT été supprimé, rien ne l'a été. */
  dryRun: boolean;
  processed: number;
  total: number;
  deleted: number;
  skipped: number;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
};

const RUNNING = 'RUNNING';

/** Tâche locale + son exposant, capturés avant toute purge. */
type SessionSfTaskRow = {
  sfTaskId: string;
  exhibitorId: string;
  companyName: string;
};

/**
 * Suppression des tâches Salesforce d'un salon, et compteurs qui alimentent les modales
 * de confirmation de /manage-sessions.
 *
 * Le chiffre est le cœur du sujet : le 28/07/2026, 6285 tâches ont été créées en
 * production parce que rien, nulle part, n'annonçait le volume avant d'agir. Toute action
 * de cet écran est donc précédée d'un décompte.
 */
@Injectable()
export class SfTaskCleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SfTaskCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly salesforce: SalesforceService,
  ) {}

  /**
   * Un run interrompu par un redémarrage resterait RUNNING pour toujours et bloquerait
   * définitivement le bouton. On les solde au démarrage.
   */
  async onApplicationBootstrap(): Promise<void> {
    const { count } = await this.prisma.sfTaskSyncRun.updateMany({
      where: { operation: 'DELETE', status: RUNNING },
      data: {
        status: 'ERROR',
        error: 'Interrompu par un redémarrage du serveur.',
        finishedAt: new Date(),
      },
    });
    if (count > 0) {
      this.logger.warn(
        `${count} suppression(s) de tâches SF laissée(s) en cours par un redémarrage — soldée(s) en ERROR.`,
      );
    }
  }

  private isSalesforceConfigured(): boolean {
    try {
      parseSalesforceConfig(process.env);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * `SF_TASK_SYNC_DRY_RUN` : aucune écriture Salesforce, suppression comprise.
   *
   * Staging partage l'org Salesforce de PRODUCTION (il n'existe pas d'org de dev), et
   * s'en protège avec ce drapeau. La synchro le respecte déjà — elle calcule tout et écrit
   * des `00TDRYRUN_*` en local au lieu d'appeler Salesforce. Une suppression est une
   * écriture comme une autre : elle doit obéir à la même règle, sinon l'écran devient
   * incohérent et quelqu'un qui se sait « en dry-run » supprimerait des tâches de
   * production sans le vouloir.
   */
  private isDryRun(): boolean {
    return parseSfTaskSyncConfig(process.env).dryRun;
  }

  /** Utilisateur d'intégration : seules SES tâches sont supprimables. */
  private integrationUsername(): string | null {
    try {
      return parseSalesforceConfig(process.env).username.trim() || null;
    } catch {
      return null;
    }
  }

  async previewSync(sessionId: string): Promise<SfTaskSyncPreview> {
    const session = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: { sfTaskSyncEnabled: true },
    });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} introuvable`);
    }

    const eligibleIds = await listEligibleExhibitorIdsForLatestGeneration(
      this.prisma,
      sessionId,
    );
    const existing = await this.prisma.tacheSF.findMany({
      where: { exhibitor: { sessionId } },
      select: { exhibitorId: true },
    });
    // Intersection en mémoire plutôt qu'un `IN` de plusieurs milliers d'ids en SQL.
    const existingIds = new Set(existing.map((row) => row.exhibitorId));
    const tasksToUpdate = eligibleIds.filter((id) =>
      existingIds.has(id),
    ).length;

    return {
      sessionId,
      enabled: session.sfTaskSyncEnabled,
      salesforceConfigured: this.isSalesforceConfigured(),
      eligibleExhibitorCount: eligibleIds.length,
      tasksToCreate: eligibleIds.length - tasksToUpdate,
      tasksToUpdate,
      existingTaskCount: existing.length,
    };
  }

  /**
   * Tâches réelles connues en base pour ce salon (les dry-run n'existent pas côté SF).
   * L'exposant est embarqué : le journal de suppression en a besoin APRÈS la purge des
   * lignes locales, où la jointure ne serait plus possible.
   */
  private async listSessionSfTasks(
    sessionId: string,
  ): Promise<SessionSfTaskRow[]> {
    const rows = await this.prisma.tacheSF.findMany({
      where: { exhibitor: { sessionId } },
      select: {
        sfTaskId: true,
        exhibitorId: true,
        exhibitor: { select: { companyName: true } },
      },
    });
    return rows
      .filter((row) => row.sfTaskId && !isDryRunSfTaskId(row.sfTaskId))
      .map((row) => ({
        sfTaskId: row.sfTaskId,
        exhibitorId: row.exhibitorId,
        companyName: row.exhibitor.companyName,
      }));
  }

  /** Une tâche qu'un commercial a fait avancer (statut ou statut VAS modifié). */
  private isHandledBySalesRep(task: SalesforceTaskAuditRecord): boolean {
    const status = task.Status?.trim() ?? '';
    const statutVas = task.Statut_VAS__c?.trim() ?? '';
    const untouchedStatus = status === '' || isSfTaskStatusEditable(status);
    const untouchedVas =
      statutVas === '' || statutVas === SF_TASK_STATUT_VAS_DEFAULT;
    return !untouchedStatus || !untouchedVas;
  }

  async previewDeletion(sessionId: string): Promise<SfTaskDeletionPreview> {
    const session = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: { sfTaskSyncEnabled: true },
    });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} introuvable`);
    }

    const ids = (await this.listSessionSfTasks(sessionId)).map(
      (row) => row.sfTaskId,
    );
    const expectedCreator = this.integrationUsername();
    const base = {
      sessionId,
      salesforceConfigured: expectedCreator != null,
      dryRun: this.isDryRun(),
      syncEnabled: session.sfTaskSyncEnabled,
      localTaskCount: ids.length,
    };

    if (expectedCreator == null || ids.length === 0) {
      return {
        ...base,
        presentInSalesforce: 0,
        alreadyAbsent: expectedCreator == null ? 0 : ids.length,
        deletable: 0,
        foreign: 0,
        handledBySalesRep: 0,
        byStatus: [],
      };
    }

    const records = await this.salesforce.getTasksByIds(ids);
    const deletableRecords = records.filter(
      (task) => task.CreatedBy?.Username === expectedCreator,
    );

    const byStatus = new Map<string, number>();
    for (const task of deletableRecords) {
      const key = task.Status?.trim() || '(sans statut)';
      byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
    }

    return {
      ...base,
      presentInSalesforce: records.length,
      alreadyAbsent: ids.length - records.length,
      deletable: deletableRecords.length,
      foreign: records.length - deletableRecords.length,
      handledBySalesRep: deletableRecords.filter((task) =>
        this.isHandledBySalesRep(task),
      ).length,
      byStatus: [...byStatus.entries()]
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  private toJob(run: {
    id: string;
    sessionId: string;
    status: string;
    dryRun: boolean;
    processed: number;
    total: number;
    deleted: number;
    skipped: number;
    error: string | null;
    startedAt: Date;
    finishedAt: Date | null;
  }): SfTaskDeletionJob {
    return {
      id: run.id,
      sessionId: run.sessionId,
      status: run.status,
      dryRun: run.dryRun,
      processed: run.processed,
      total: run.total,
      deleted: run.deleted,
      skipped: run.skipped,
      error: run.error,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
    };
  }

  /**
   * Salons retirés de l'app qui gardent des tâches vivantes dans Salesforce.
   *
   * Sans ça, retirer un salon rendrait son bouton de suppression inatteignable : il sort de
   * la liste des salons gérés, et le reliquat deviendrait invisible — exactement l'angle
   * mort qui a laissé 6285 tâches en production après la désactivation du salon.
   */
  async listSessionsWithOrphanSfTasks(): Promise<SessionSfTaskSummary[]> {
    const rows = await this.prisma.tacheSF.findMany({
      where: { exhibitor: { session: { isActive: false } } },
      select: {
        exhibitor: {
          select: {
            sessionId: true,
            session: { select: { displayName: true } },
          },
        },
      },
    });

    const bySession = new Map<string, SessionSfTaskSummary>();
    for (const row of rows) {
      const { sessionId, session } = row.exhibitor;
      const current = bySession.get(sessionId);
      if (current) {
        current.taskCount += 1;
      } else {
        bySession.set(sessionId, {
          sessionId,
          displayName: session.displayName,
          taskCount: 1,
        });
      }
    }
    return [...bySession.values()].sort((a, b) => b.taskCount - a.taskCount);
  }

  /** Suppressions en cours ou terminées récemment (fenêtre de grâce pour l'affichage final). */
  async listDeletionJobs(graceMs = 90_000): Promise<SfTaskDeletionJob[]> {
    const runs = await this.prisma.sfTaskSyncRun.findMany({
      where: {
        operation: 'DELETE',
        OR: [
          { status: RUNNING },
          { finishedAt: { gte: new Date(Date.now() - graceMs) } },
        ],
      },
      orderBy: { startedAt: 'desc' },
    });
    const seen = new Set<string>();
    const jobs: SfTaskDeletionJob[] = [];
    for (const run of runs) {
      if (seen.has(run.sessionId)) {
        continue;
      }
      seen.add(run.sessionId);
      jobs.push(this.toJob(run));
    }
    return jobs;
  }

  /**
   * Démarre la suppression des tâches d'un salon et rend la main immédiatement : le travail
   * réel tourne en arrière-plan et sa progression se lit dans `listDeletionJobs`, donc elle
   * survit à un rechargement de page et reste visible par tous les utilisateurs.
   */
  async startDeletion(
    sessionId: string,
    actorEmail?: string | null,
  ): Promise<SfTaskDeletionJob> {
    const session = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: { sfTaskSyncEnabled: true, displayName: true },
    });
    if (!session) {
      throw new NotFoundException(`Session ${sessionId} introuvable`);
    }
    // Supprimer en laissant la synchro ouverte serait un coup d'épée dans l'eau : le
    // recalcul suivant recréerait tout, avec de nouvelles ids.
    if (session.sfTaskSyncEnabled) {
      throw new BadRequestException(
        'Désactiver d’abord la synchronisation Salesforce de ce salon : ' +
          'sinon le prochain recalcul recréerait immédiatement les tâches supprimées.',
      );
    }
    if (!this.isSalesforceConfigured()) {
      throw new ServiceUnavailableException(
        'Salesforce n’est pas configuré sur cet environnement.',
      );
    }

    const running = await this.prisma.sfTaskSyncRun.findFirst({
      where: { sessionId, operation: 'DELETE', status: RUNNING },
    });
    if (running) {
      throw new ConflictException(
        'Une suppression est déjà en cours pour ce salon.',
      );
    }

    const tasks = await this.listSessionSfTasks(sessionId);
    const dryRun = this.isDryRun();
    const run = await this.prisma.sfTaskSyncRun.create({
      data: {
        trigger: 'MANUAL',
        operation: 'DELETE',
        status: RUNNING,
        sessionId,
        dryRun,
        total: tasks.length,
        triggeredByEmail: actorEmail?.trim() || null,
      },
    });

    this.logger.log(
      `Suppression des tâches SF démarrée pour « ${session.displayName} »` +
        `${dryRun ? ' [DRY-RUN, aucune écriture Salesforce]' : ''} : ` +
        `${tasks.length} tâche(s) candidate(s) (run ${run.id}, demandée par ${actorEmail ?? 'inconnu'}).`,
    );

    void this.runDeletion(run.id, sessionId, tasks);
    return this.toJob(run);
  }

  private async runDeletion(
    runId: string,
    sessionId: string,
    tasks: SessionSfTaskRow[],
  ): Promise<void> {
    try {
      const expectedCreator = this.integrationUsername();
      if (expectedCreator == null) {
        throw new Error('Configuration Salesforce absente.');
      }

      const ids = tasks.map((task) => task.sfTaskId);
      const records = await this.salesforce.getTasksByIds(ids);
      const byId = new Map(records.map((task) => [task.Id, task] as const));

      // Garde de provenance, identique au script `sf-delete-tasks-by-id` : une tâche créée
      // à la main par un humain n'est jamais supprimée, même si la base la référence.
      const deletableIds = records
        .filter((task) => task.CreatedBy?.Username === expectedCreator)
        .map((task) => task.Id);
      const foreignCount = records.length - deletableIds.length;
      // Absentes de Salesforce : rien à supprimer là-bas, mais la ligne locale doit partir.
      const alreadyAbsentIds = ids.filter((id) => !byId.has(id));

      if (foreignCount > 0) {
        this.logger.warn(
          `Suppression ${runId} : ${foreignCount} tâche(s) non créée(s) par ${expectedCreator} — conservée(s).`,
        );
      }

      let processed = alreadyAbsentIds.length;
      let deleted = 0;
      const deletedIds: string[] = [];
      const failures: Array<{ id: string; message: string }> = [];

      await this.prisma.sfTaskSyncRun.update({
        where: { id: runId },
        data: { processed, skipped: foreignCount },
      });

      // Dry-run : l'inventaire (lecture seule) a bien tourné, on s'arrête juste avant la
      // seule étape qui écrit. Ni suppression Salesforce, ni purge locale — la manip doit
      // pouvoir être rejouée à l'identique.
      if (this.isDryRun()) {
        await this.persistDryRunItems(runId, tasks, deletableIds);
        await this.prisma.sfTaskSyncRun.update({
          where: { id: runId },
          data: {
            status: 'DONE',
            processed: tasks.length,
            deleted: deletableIds.length,
            skipped: foreignCount,
            finishedAt: new Date(),
          },
        });
        this.logger.warn(
          `Suppression ${runId} en DRY-RUN (SF_TASK_SYNC_DRY_RUN) : ` +
            `${deletableIds.length} tâche(s) auraient été supprimées, aucune écriture Salesforce, ` +
            'aucune ligne TacheSF purgée.',
        );
        return;
      }

      for (let i = 0; i < deletableIds.length; i += SF_BULK_BATCH_SIZE) {
        const batch = deletableIds.slice(i, i + SF_BULK_BATCH_SIZE);
        const results = await this.salesforce.deleteTasks(batch);
        for (const result of results) {
          if (result.success) {
            deleted += 1;
            deletedIds.push(result.id);
          } else {
            failures.push({
              id: result.id,
              message:
                result.errors?.map((e) => e.message).join(' ; ') ??
                'Échec inconnu',
            });
          }
        }
        processed += batch.length;
        await this.prisma.sfTaskSyncRun.update({
          where: { id: runId },
          data: { processed, deleted },
        });
      }

      // Les lignes locales ne partent que pour ce qui n'existe plus côté Salesforce :
      // une tâche conservée (créée par un humain) ou en échec garde sa TacheSF, sinon
      // l'application perdrait sa trace et la recréerait en double.
      await this.persistDeletionItems(runId, tasks, deletedIds, failures);
      await this.dropLocalTasks(sessionId, [
        ...deletedIds,
        ...alreadyAbsentIds,
      ]);

      await this.prisma.sfTaskSyncRun.update({
        where: { id: runId },
        data: {
          status: 'DONE',
          processed,
          deleted,
          skipped: foreignCount + failures.length,
          finishedAt: new Date(),
          error:
            failures.length > 0
              ? `${failures.length} suppression(s) refusée(s) par Salesforce.`
              : null,
        },
      });
      this.logger.log(
        `Suppression ${runId} terminée : ${deleted} supprimée(s), ` +
          `${foreignCount} conservée(s) (autre créateur), ${failures.length} en échec, ` +
          `${alreadyAbsentIds.length} déjà absente(s).`,
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.error(`Suppression ${runId} échouée : ${message}`);
      await this.prisma.sfTaskSyncRun
        .update({
          where: { id: runId },
          data: { status: 'ERROR', error: message, finishedAt: new Date() },
        })
        .catch(() => undefined);
    }
  }

  /**
   * Purge les `TacheSF` locales dont la tâche Salesforce n'existe plus.
   *
   * Le filtre session est redondant — les ids viennent déjà de `listSessionSfTasks` — mais
   * il est porté par l'instruction destructrice elle-même : c'est la dernière ligne de
   * défense si une id venait un jour d'ailleurs. Un `deleteMany` sans périmètre est
   * exactement le genre de requête qui déborde.
   */
  private async dropLocalTasks(
    sessionId: string,
    sfTaskIds: string[],
  ): Promise<void> {
    for (let i = 0; i < sfTaskIds.length; i += SF_BULK_BATCH_SIZE) {
      await this.prisma.tacheSF.deleteMany({
        where: {
          sfTaskId: { in: sfTaskIds.slice(i, i + SF_BULK_BATCH_SIZE) },
          exhibitor: { sessionId },
        },
      });
    }
  }

  /** Journal d'une simulation : ce qui aurait été supprimé, sans rien avoir touché. */
  private async persistDryRunItems(
    runId: string,
    tasks: SessionSfTaskRow[],
    deletableIds: string[],
  ): Promise<void> {
    try {
      const byTaskId = new Map(tasks.map((task) => [task.sfTaskId, task]));
      const data = deletableIds
        .map((sfTaskId) => {
          const task = byTaskId.get(sfTaskId);
          return task
            ? {
                runId,
                exhibitorId: task.exhibitorId,
                companyName: task.companyName,
                action: 'dry-run',
                reason:
                  'Simulation : tâche non supprimée (SF_TASK_SYNC_DRY_RUN).',
                sfTaskId,
              }
            : null;
        })
        .filter((item) => item != null);

      for (let i = 0; i < data.length; i += 500) {
        await this.prisma.sfTaskSyncRunItem.createMany({
          data: data.slice(i, i + 500),
        });
      }
    } catch (e) {
      this.logger.warn(
        `Journal de la simulation ${runId} non écrit : ${String(e)}`,
      );
    }
  }

  /**
   * Journalise le détail (une ligne par tâche) : c'est la seule trace exploitable a
   * posteriori des ids réellement supprimées. Best-effort — un échec d'écriture ne doit pas
   * faire échouer une suppression déjà effectuée côté Salesforce.
   */
  private async persistDeletionItems(
    runId: string,
    tasks: SessionSfTaskRow[],
    deletedIds: string[],
    failures: Array<{ id: string; message: string }>,
  ): Promise<void> {
    try {
      const byTaskId = new Map(tasks.map((task) => [task.sfTaskId, task]));
      const failureById = new Map(failures.map((f) => [f.id, f.message]));
      const data = [...deletedIds, ...failures.map((f) => f.id)]
        .map((sfTaskId) => {
          const task = byTaskId.get(sfTaskId);
          if (!task) {
            return null;
          }
          const failure = failureById.get(sfTaskId);
          return {
            runId,
            exhibitorId: task.exhibitorId,
            companyName: task.companyName,
            action: failure ? 'skipped' : 'deleted',
            reason: failure ?? null,
            sfTaskId,
          };
        })
        .filter((item) => item != null);

      for (let i = 0; i < data.length; i += 500) {
        await this.prisma.sfTaskSyncRunItem.createMany({
          data: data.slice(i, i + 500),
        });
      }
    } catch (e) {
      this.logger.warn(
        `Journal détaillé de la suppression ${runId} non écrit : ${String(e)}`,
      );
    }
  }
}
