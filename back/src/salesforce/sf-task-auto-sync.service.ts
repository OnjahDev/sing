import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import { ExhibitorCatalogService } from '../graphql-api/exhibitor-catalog.service';
import { ExhibitorScoredProductService } from '../graphql-api/exhibitor-scored-product.service';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { parseSalesforceConfig } from './salesforce.config';
import { parseSfTaskSyncConfig } from './sf-task-sync.config';
import { SalesforceService } from './salesforce.service';
import {
  updateSFTasksLifecycle,
  type UpdateSFTasksLifecycleResult,
} from './sf-tasks.service';
import {
  persistSfTaskSyncRun,
  type SfTaskSyncTrigger,
} from './persist-sf-task-sync-run';
import {
  isSfTaskSyncEnabledForSession,
  sfTaskSyncDisabledMessage,
} from './sf-task-sync-permission';

/** Contexte de déclenchement (pour le journal d'audit `SfTaskSyncRun`). */
export type SfTaskSyncContext = {
  recoJobId?: string | null;
  productScoreGenerationId?: string | null;
  sessionId?: string | null;
  /** CRON (recalcul nocturne) ou AUTO (recalcul manuel). Défaut : AUTO. */
  trigger?: SfTaskSyncTrigger;
};

/** Pourquoi une synchro n'a rien poussé (repris tel quel dans le suivi du RecoJob). */
export type SfTaskAutoSyncSkipReason =
  /** Credentials absents (dev / CI) : la synchro n'a de toute façon rien à faire. */
  | 'salesforce-not-configured'
  /** Salon non autorisé à pousser (drapeau `ExpoSession.sfTaskSyncEnabled`). */
  | 'session-sync-disabled';

/**
 * Résultat d'une synchro auto. Le saut est explicite et motivé : il ne doit JAMAIS
 * ressembler à une synchro vide réussie, sinon on ne distingue plus « rien à faire » de
 * « pas le droit de pousser ».
 */
export type SfTaskAutoSyncOutcome =
  | { status: 'skipped'; reason: SfTaskAutoSyncSkipReason; message: string }
  | { status: 'done'; result: UpdateSFTasksLifecycleResult };

/**
 * Orchestre le cycle de vie des tâches Salesforce **en application** (hors CLI),
 * pour être déclenché automatiquement après chaque import de recommandations
 * (cf. `RecoJobService.applyEngineResultLocked`).
 *
 * Assemble les dépendances comme la CLI `scripts/update-sf-tasks.ts` : les services
 * catalogue ne dépendent que de Prisma, donc on les instancie directement plutôt
 * que d'importer tout `GraphqlApiModule` (évite couplage / cycle de modules).
 */
@Injectable()
export class SfTaskAutoSyncService {
  private readonly logger = new Logger(SfTaskAutoSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly datalake: DatalakeSqlService,
    private readonly salesforce: SalesforceService,
  ) {}

  /** Salesforce configuré (sinon on saute silencieusement, ex. dev / CI). */
  private isSalesforceConfigured(): boolean {
    try {
      parseSalesforceConfig(process.env);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Lance le cycle de vie pour tous les exposants éligibles de la session courante.
   * Ne lève jamais pour une configuration absente ; les erreurs par exposant sont
   * isolées par `updateSFTasksLifecycle`.
   *
   * Deux gardes avant toute écriture : Salesforce configuré, ET salon explicitement
   * autorisé à pousser. La seconde est aussi appliquée par l'appelant
   * (`RecoJobService.runSfTaskSyncAfterImport`) ; ce doublon est volontaire — c'est ici le
   * dernier point de passage commun à tous les déclencheurs (recalcul manuel, webhook
   * moteur, cron nocturne), donc un futur appelant est couvert sans rien avoir à savoir.
   */
  async syncForLatestGeneration(
    context: SfTaskSyncContext = {},
  ): Promise<SfTaskAutoSyncOutcome> {
    const sessionId = context.sessionId?.trim() || defaultSessionIdFromEnv();

    if (!this.isSalesforceConfigured()) {
      this.logger.debug(
        'Sync tâches SF ignorée : configuration Salesforce absente.',
      );
      return {
        status: 'skipped',
        reason: 'salesforce-not-configured',
        message: 'Salesforce non configuré',
      };
    }

    if (!(await isSfTaskSyncEnabledForSession(this.prisma, sessionId))) {
      const message = sfTaskSyncDisabledMessage(sessionId);
      this.logger.warn(`Sync tâches SF ignorée : ${message}`);
      return { status: 'skipped', reason: 'session-sync-disabled', message };
    }

    const exhibitors = new ExhibitorCatalogService(this.prisma);
    const scored = new ExhibitorScoredProductService(this.prisma);
    const syncConfig = parseSfTaskSyncConfig(process.env);
    const startedAt = new Date();

    if (syncConfig.dryRun) {
      this.logger.warn(
        'Sync tâches SF en mode DRY-RUN (SF_TASK_SYNC_DRY_RUN) : aucun écrit sur Salesforce, TacheSF locales en 00TDRYRUN_*.',
      );
    }

    const result = await updateSFTasksLifecycle(
      {
        prisma: this.prisma,
        exhibitors,
        scored,
        datalake: {
          getSalesforceUserIdByEmail: (email, session) =>
            this.datalake.getSalesforceUserIdByEmail(email, session),
          getSalesforceAccountIdByCompanyName: (companyName, session) =>
            this.datalake.getSalesforceAccountIdByCompanyName(
              companyName,
              session,
            ),
          getSalesforceOpportunityIdByCompanyName: (companyName, session) =>
            this.datalake.getSalesforceOpportunityIdByCompanyName(
              companyName,
              session,
            ),
        },
        salesforce: {
          getTask: (id) => this.salesforce.getTask(id),
          updateTask: (id, patch) => this.salesforce.updateTask(id, patch),
        },
      },
      {
        sessionId,
        limit: this.syncLimit(),
        dryRun: syncConfig.dryRun,
        logger: {
          info: (message) => this.logger.log(message),
          warn: (message) => this.logger.warn(message),
        },
      },
    );

    // Journal d'audit a posteriori (ne fait jamais échouer la synchro).
    const runId = await persistSfTaskSyncRun(
      this.prisma,
      {
        trigger: context.trigger ?? 'AUTO',
        recoJobId: context.recoJobId ?? null,
        productScoreGenerationId: context.productScoreGenerationId ?? null,
        sessionId,
        dryRun: syncConfig.dryRun,
        startedAt,
      },
      result,
    );
    if (runId) {
      this.logger.log(
        `Journal de synchro SF persisté : SfTaskSyncRun ${runId}`,
      );
    } else {
      this.logger.warn(
        'Journal de synchro SF non persisté (échec écriture SfTaskSyncRun).',
      );
    }

    return { status: 'done', result };
  }

  /**
   * Limite optionnelle d'exposants (debug / tests) via `SF_TASK_SYNC_LIMIT`.
   */
  private syncLimit(): number | undefined {
    const raw = process.env.SF_TASK_SYNC_LIMIT?.trim();
    if (!raw) {
      return undefined;
    }
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
}
