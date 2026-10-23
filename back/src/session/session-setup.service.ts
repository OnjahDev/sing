import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { RecoJob } from '@prisma/client';
import { ACTIVE_STATUSES } from '../reco/reco-job.service';
import { RecoJobConfig } from '../reco/reco-job.config';
import { RecoJobService } from '../reco/reco-job.service';
import { RECO_IMPORT_PROGRESS } from '../reco/reco-progress.constants';
import { RecoTriggerService } from '../reco/reco-trigger.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  inspectSessionArtifacts,
  type SessionArtifactsStatus,
} from './provisioning/session-artifacts.util';
import { provisionTaxonomyForSession } from './provisioning/taxonomy-provisioning.service';
import { SessionService } from './session.service';

export type SetupStepId = 'reco' | 'import' | 'taxonomy' | 'groups';

export type SetupStepOutcome =
  | 'pending'
  | 'skipped'
  | 'running'
  | 'completed'
  | 'failed';

export type SetupStepRunResult = {
  step: SetupStepId;
  status: SetupStepOutcome;
  message?: string | null;
  /** Progression live 0-100 (étape reco surtout) pour la barre côté front. */
  percent?: number | null;
};

/**
 * État d'initialisation d'une session, dérivé du RecoJob (source de vérité serveur).
 * Identique pour tous les utilisateurs → permet d'afficher la même progression à
 * quiconque ouvre le panneau de gestion, pas seulement à l'auteur de l'ajout.
 */
export type SetupState = {
  sessionId: string;
  displayName: string;
  running: boolean;
  steps: SetupStepRunResult[];
};

/** Fenêtre de grâce : on continue d'exposer un setup terminé pendant ce délai
 * (afin que tous les clients voient l'état final « terminé » avant disparition). */
const SETUP_GRACE_MS = 90_000;

@Injectable()
export class SessionSetupService {
  private readonly logger = new Logger(SessionSetupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly recoTrigger: RecoTriggerService,
    private readonly recoJobs: RecoJobService,
    private readonly recoConfig: RecoJobConfig,
  ) {}

  inspect(sessionId: string): SessionArtifactsStatus {
    return inspectSessionArtifacts(sessionId);
  }

  async ensureStep(
    sessionId: string,
    step: SetupStepId,
  ): Promise<SetupStepRunResult> {
    const row = await this.sessions.getById(sessionId);
    const mock = process.env.LLM_MODE === 'MOCK';

    try {
      switch (step) {
        // Les 3 étapes du wizard sont des VUES séquentielles d'un même RecoJob :
        //   reco   → calcul moteur vas_recommender (0-100 % moteur) ;
        //   import → import en base (taxonomie + catalogue + exposants + recommandations) ;
        //   groups → provisionnement des groupes produits (déclenché en fin d'import).
        // Aucune de ces étapes ne provisionne directement : l'import en base
        // (RecoJobService.applyEngineResult) fait tout le travail en arrière-plan.
        case 'reco': {
          return this.ensureRecoStep(sessionId);
        }
        case 'import': {
          return this.ensureImportStep(sessionId);
        }
        case 'groups': {
          return this.ensureGroupsStep(sessionId);
        }
        // Étape legacy hors wizard : régénère l'artefact `taxonomy.json` (seed
        // versionné) à la demande. La table taxonomie est, elle, rafraîchie
        // automatiquement par l'import reco.
        case 'taxonomy': {
          if (inspectSessionArtifacts(sessionId).taxonomy) {
            return {
              step,
              status: 'skipped',
              message: 'Taxonomie déjà présente.',
            };
          }
          const tax = await provisionTaxonomyForSession(
            this.prisma,
            row.id,
            row.dataLakeSessionLabel,
            { mock, onLog: (msg) => this.logger.log(msg) },
          );
          return {
            step,
            status: 'completed',
            message: `${tax.termCount} terme(s) taxonomie provisionné(s).`,
          };
        }
        default: {
          const _exhaustive: never = step;
          return _exhaustive;
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Setup ${step} (${sessionId}) échoué : ${message}`);
      return { step, status: 'failed', message };
    }
  }

  /**
   * Déclenche (si besoin) le calcul de recommandations et renvoie l'état de l'étape
   * `reco`. Seule étape du wizard qui DÉCLENCHE un job ; les étapes `import`/`groups`
   * se contentent d'observer (lecture seule). L'import + le provisionnement des groupes
   * sont pilotés en arrière-plan par le webhook moteur + le reconcile cron.
   */
  private async ensureRecoStep(sessionId: string): Promise<SetupStepRunResult> {
    const step: SetupStepId = 'reco';

    if (!this.recoConfig.hasEngine()) {
      return {
        step,
        status: 'failed',
        message:
          'Moteur de recommandation non configuré (VAS_RECOMMENDER_URL).',
      };
    }

    let job = await this.findReferenceJob(sessionId);
    // On ne (re)déclenche QUE s'il n'existe aucun job, ou si le dernier est terminal
    // mais en erreur ? Non : un dernier job DONE/ERROR n'est pas re-déclenché ici
    // (réactivation = pas de recalcul implicite). On déclenche uniquement si aucun job.
    if (!job) {
      try {
        job = await this.recoTrigger.trigger({
          triggeredBy: 'ADMIN',
          sessionId,
        });
      } catch (e) {
        if (e instanceof ConflictException) {
          job = await this.recoJobs.findActive(sessionId);
        } else if (e instanceof ServiceUnavailableException) {
          return { step, status: 'failed', message: e.message };
        } else {
          throw e;
        }
      }
    }

    if (!job) {
      return {
        step,
        status: 'failed',
        message: 'Impossible de démarrer le calcul de recommandations.',
      };
    }

    const { steps } = await this.computeSetupState(sessionId, job);
    return steps[0];
  }

  /** Étape `import` en lecture seule (état dérivé du job reco existant). */
  private async ensureImportStep(
    sessionId: string,
  ): Promise<SetupStepRunResult> {
    const job = await this.findReferenceJob(sessionId);
    if (!job) {
      return {
        step: 'import',
        status: 'failed',
        message: 'Aucun calcul de recommandations à importer.',
      };
    }
    const { steps } = await this.computeSetupState(sessionId, job);
    return steps[1];
  }

  /** Étape `groups` en lecture seule (état dérivé du job reco existant). */
  private async ensureGroupsStep(
    sessionId: string,
  ): Promise<SetupStepRunResult> {
    const job = await this.findReferenceJob(sessionId);
    if (!job) {
      return {
        step: 'groups',
        status: 'failed',
        message:
          'Aucun calcul de recommandations pour provisionner les groupes.',
      };
    }
    const { steps } = await this.computeSetupState(sessionId, job);
    return steps[2];
  }

  /** Job de référence d'une session : actif sinon le plus récent. */
  private async findReferenceJob(sessionId: string): Promise<RecoJob | null> {
    return (
      (await this.recoJobs.findActive(sessionId)) ??
      (await this.prisma.recoJob.findFirst({
        where: { sessionId },
        orderBy: { createdAt: 'desc' },
      }))
    );
  }

  /**
   * État partagé du setup d'une session, dérivé du RecoJob (read-only, ne déclenche
   * rien). Utilisé par le query `activeExpoSessionSetups` pour que tous les
   * utilisateurs voient la même progression que l'auteur de l'ajout.
   */
  async computeSetupState(
    sessionId: string,
    referenceJob?: RecoJob | null,
  ): Promise<SetupState> {
    const session = await this.sessions.getById(sessionId).catch(() => null);
    const displayName = session?.displayName ?? sessionId;
    const job = referenceJob ?? (await this.findReferenceJob(sessionId));

    if (!job) {
      return {
        sessionId,
        displayName,
        running: false,
        steps: [
          { step: 'reco', status: 'pending' },
          { step: 'import', status: 'pending' },
          { step: 'groups', status: 'pending' },
        ],
      };
    }

    const progress = await this.recoJobs.readSetupProgress(job.id);
    const liveJob = progress?.job ?? job;
    const engineDone =
      progress?.engineDone ??
      (liveJob.status === 'DONE' || liveJob.status === 'ERROR');
    const running = (ACTIVE_STATUSES as readonly string[]).includes(
      liveJob.status,
    );
    return {
      sessionId,
      displayName,
      running,
      steps: this.buildSteps(liveJob, engineDone),
    };
  }

  /** Initialisations en cours ou récemment terminées (fenêtre de grâce), une par
   * session, pour le suivi partagé du panneau de gestion. */
  async listActiveSetups(): Promise<SetupState[]> {
    const since = new Date(Date.now() - SETUP_GRACE_MS);
    const jobs = await this.prisma.recoJob.findMany({
      where: {
        OR: [
          { status: { in: [...ACTIVE_STATUSES] } },
          { finishedAt: { gte: since } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    const seen = new Set<string>();
    const states: SetupState[] = [];
    for (const job of jobs) {
      if (!job.sessionId || seen.has(job.sessionId)) {
        continue;
      }
      seen.add(job.sessionId);
      states.push(await this.computeSetupState(job.sessionId, job));
    }
    return states;
  }

  /**
   * Dérive l'état des 3 étapes (reco → import → groups) depuis un RecoJob + le flag
   * `engineDone`. Source unique de vérité, partagée par les étapes du wizard et par
   * l'état partagé `computeSetupState`. Garantit un séquencement propre :
   * pending → running → completed (ou failed sur l'étape concernée).
   */
  private buildSteps(job: RecoJob, engineDone: boolean): SetupStepRunResult[] {
    const { GROUPS_START } = RECO_IMPORT_PROGRESS;
    const raw = job.percent ?? 0;

    const recoDone: SetupStepRunResult = {
      step: 'reco',
      status: 'completed',
      percent: 100,
      message: 'Recommandations calculées.',
    };
    const importDone: SetupStepRunResult = {
      step: 'import',
      status: 'completed',
      percent: 100,
      message: this.importDoneMessage(job),
    };

    if (job.status === 'DONE') {
      return [
        recoDone,
        importDone,
        {
          step: 'groups',
          status: 'completed',
          percent: 100,
          message: 'Groupes produits provisionnés.',
        },
      ];
    }

    if (job.status === 'ERROR') {
      const message = job.error ?? 'Étape en échec.';
      if (!engineDone) {
        return [
          { step: 'reco', status: 'failed', message },
          { step: 'import', status: 'pending' },
          { step: 'groups', status: 'pending' },
        ];
      }
      if (raw < GROUPS_START) {
        return [
          recoDone,
          { step: 'import', status: 'failed', message },
          { step: 'groups', status: 'pending' },
        ];
      }
      return [
        recoDone,
        { step: 'import', status: 'completed', percent: 100 },
        { step: 'groups', status: 'failed', message },
      ];
    }

    // Phase moteur (calcul des recommandations).
    if (!engineDone) {
      const phase = job.phase?.trim() || 'en cours';
      const percent = job.percent ?? null;
      const percentText = percent != null ? ` (${Math.round(percent)} %)` : '';
      return [
        {
          step: 'reco',
          status: 'running',
          percent,
          message: `${phase}${percentText}`,
        },
        { step: 'import', status: 'pending' },
        { step: 'groups', status: 'pending' },
      ];
    }

    // Phase d'import des données (moteur terminé, avant la bascule groupes).
    if (raw < GROUPS_START) {
      const stepPercent = Math.round(
        (Math.min(raw, GROUPS_START) / GROUPS_START) * 100,
      );
      const phase = job.phase?.trim() || 'Import en cours';
      return [
        recoDone,
        {
          step: 'import',
          status: 'running',
          percent: stepPercent,
          message: `${phase} (${stepPercent} %)`,
        },
        { step: 'groups', status: 'pending' },
      ];
    }

    // Phase de provisionnement des groupes (bande GROUPS_START..100 remappée 0-100 %).
    const span = 100 - GROUPS_START;
    const stepPercent =
      raw > GROUPS_START
        ? Math.min(100, Math.round(((raw - GROUPS_START) / span) * 100))
        : 0;
    const phase = job.phase?.trim() || 'Provisionnement des groupes produits';
    return [
      recoDone,
      importDone,
      {
        step: 'groups',
        status: 'running',
        percent: stepPercent,
        message: phase,
      },
    ];
  }

  private importDoneMessage(job: {
    recommendationCount: number | null;
    exhibitorCount: number | null;
  }): string {
    const parts = [
      job.recommendationCount != null
        ? `${job.recommendationCount} recommandation(s)`
        : null,
      job.exhibitorCount != null ? `${job.exhibitorCount} exposant(s)` : null,
    ].filter(Boolean);
    return parts.length > 0
      ? `Données importées — ${parts.join(', ')}.`
      : 'Données importées.';
  }
}
