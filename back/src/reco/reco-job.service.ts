import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import type { RecoJob } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SfTaskAutoSyncService } from '../salesforce/sf-task-auto-sync.service';
import {
  isSfTaskSyncEnabledForSession,
  sfTaskSyncDisabledMessage,
} from '../salesforce/sf-task-sync-permission';
import {
  generateTaxonomyArtifact,
  upsertTaxonomyArtifact,
} from '../session/provisioning/taxonomy-provisioning.service';
import { provisionGroupsForSession } from '../session/provisioning/group-provisioning.service';
import { enrichProductGroupRows } from '../data-import/enrich-product-group-rows';
import { RecoImportService } from './reco-import.service';
import { RecoJobConfig } from './reco-job.config';
import { RECO_IMPORT_PROGRESS } from './reco-progress.constants';
import { engineStatusToResult, type EngineJobStatus } from './reco-engine-sync';

export const ACTIVE_STATUSES = ['PENDING', 'RUNNING'] as const;

/** Résultat moteur normalisé (depuis webhook ou poll de réconciliation). */
export type EngineResult = {
  engineJobId?: string | null;
  status?: string; // PENDING | RUNNING | DONE | ERROR
  recommendationsPath?: string | null;
  priorisationPath?: string | null;
  cataloguePath?: string | null;
  phase?: string | null;
  percent?: number | null;
  error?: string | null;
};

@Injectable()
export class RecoJobService {
  private readonly logger = new Logger(RecoJobService.name);
  /** Jobs en cours de traitement (anti double-import webhook async ↔ reconcile). */
  private readonly processing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly importer: RecoImportService,
    private readonly sfAutoSync: SfTaskAutoSyncService,
    private readonly config: RecoJobConfig,
  ) {}

  /**
   * Interroge le moteur pour un job actif et applique le résultat (webhook de secours).
   * Retourne le job à jour en base.
   */
  async syncFromEngine(recoJobId: string): Promise<RecoJob | null> {
    const job = await this.prisma.recoJob.findUnique({
      where: { id: recoJobId },
    });
    if (!job?.engineJobId || !this.config.hasEngine()) {
      return job;
    }
    if (job.status === 'DONE' || job.status === 'ERROR') {
      return job;
    }
    try {
      const res = await fetch(
        `${this.config.recommenderUrl}/jobs/${job.engineJobId}`,
        { signal: AbortSignal.timeout(this.config.timeoutMs) },
      );
      if (!res.ok) {
        return job;
      }
      const engine = (await res.json()) as EngineJobStatus;
      await this.applyEngineResult(
        recoJobId,
        engineStatusToResult(job.engineJobId, engine),
      );
    } catch (e) {
      this.logger.debug(`syncFromEngine ${recoJobId} : ${String(e)}`);
    }
    return this.prisma.recoJob.findUnique({ where: { id: recoJobId } });
  }

  /**
   * Progression du setup en LECTURE SEULE, décomposée en deux temps :
   *  - `engineDone = false` → le moteur vas_recommender calcule encore ; `job` porte
   *    la phase/percent moteur (overlay live) pour l'étape « Calcul des recommandations ».
   *  - `engineDone = true` → le moteur a fini ; la phase d'IMPORT EN BASE prend le
   *    relais (taxonomie → catalogue → exposants → recommandations → groupes), dont
   *    la progression est écrite en DB. On retourne alors le `job` DB tel quel (sans
   *    overlay du 100 % moteur) pour laisser remonter la progression d'import.
   *
   * N'écrit RIEN en base et ne déclenche PAS l'import (piloté par le webhook + le
   * reconcile cron) : évite qu'un poll tombant sur un moteur `DONE` lance un import
   * synchrone lourd qui figerait l'UI.
   */
  async readSetupProgress(
    recoJobId: string,
  ): Promise<{ job: RecoJob; engineDone: boolean } | null> {
    const job = await this.prisma.recoJob.findUnique({
      where: { id: recoJobId },
    });
    if (!job) {
      return null;
    }
    // Job terminal : moteur ET import terminés (ou en erreur).
    if (job.status === 'DONE' || job.status === 'ERROR') {
      return { job, engineDone: true };
    }
    if (!job.engineJobId || !this.config.hasEngine()) {
      return { job, engineDone: false };
    }
    try {
      const res = await fetch(
        `${this.config.recommenderUrl}/jobs/${job.engineJobId}`,
        { signal: AbortSignal.timeout(this.config.timeoutMs) },
      );
      if (!res.ok) {
        return { job, engineDone: false };
      }
      const live = (await res.json()) as {
        status?: string | null;
        phase?: string | null;
        percent?: number | null;
      };
      const engineDone =
        live.status === 'DONE' ||
        live.status === 'ERROR' ||
        (live.percent != null && live.percent >= 100);
      if (engineDone) {
        // Phase d'import en base : la progression est en DB (pas d'overlay moteur).
        return { job, engineDone: true };
      }
      return {
        job: {
          ...job,
          phase: live.phase ?? job.phase,
          percent: live.percent ?? job.percent,
        },
        engineDone: false,
      };
    } catch {
      // Moteur injoignable : on retombe sur l'état DB (dernier reconcile/webhook).
      return { job, engineDone: false };
    }
  }

  /**
   * Fabrique une fonction de progression throttlée pour la phase d'import en base.
   * Écrit `phase`/`message`/`percent` sur le RecoJob (lus par la page admin via
   * `message` et par le suivi setup via `phase`). N'écrit qu'au changement de
   * pourcentage entier ou de libellé → ~100 updates max sur ~1M lignes.
   * Best-effort : un échec d'écriture de progression ne casse pas l'import.
   */
  private importProgressUpdater(
    jobId: string,
  ): (progress: { phase: string; percent: number }) => Promise<void> {
    let lastPercent = -1;
    let lastPhase = '';
    return async ({ phase, percent }) => {
      const rounded = Math.max(0, Math.min(100, Math.round(percent)));
      if (rounded === lastPercent && phase === lastPhase) {
        return;
      }
      lastPercent = rounded;
      lastPhase = phase;
      try {
        await this.prisma.recoJob.update({
          where: { id: jobId },
          data: { phase, message: phase, percent: rounded },
        });
      } catch (e) {
        this.logger.debug(`progress ${jobId} : ${String(e)}`);
      }
    };
  }

  /** Job non terminal en cours pour une session (garde-fou anti-doublon par tenant). */
  findActive(sessionId?: string): Promise<RecoJob | null> {
    return this.prisma.recoJob.findFirst({
      where: {
        status: { in: [...ACTIVE_STATUSES] },
        ...(sessionId ? { sessionId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Applique un résultat moteur à un RecoJob (idempotent) :
   * - DONE  → importe les CSV produits + relie la génération de scores ;
   * - ERROR → enregistre l'erreur ;
   * - sinon → met à jour la progression (phase/percent).
   */
  async applyEngineResult(
    recoJobId: string,
    result: EngineResult,
  ): Promise<void> {
    const job = await this.prisma.recoJob.findUnique({
      where: { id: recoJobId },
    });
    if (!job) {
      this.logger.warn(`RecoJob ${recoJobId} introuvable`);
      return;
    }
    if (job.status === 'DONE' || job.status === 'ERROR') {
      return; // idempotent : déjà terminé
    }
    // Anti-concurrence intra-process : le webhook (acké en async) et le reconcile
    // peuvent appliquer le même résultat en parallèle → un seul gagne, l'autre sort
    // (sinon double import = 2 ProductScoreGeneration). Check + add atomiques (mono-thread).
    if (this.processing.has(recoJobId)) {
      return;
    }
    this.processing.add(recoJobId);
    try {
      await this.applyEngineResultLocked(job, result);
    } finally {
      this.processing.delete(recoJobId);
    }
  }

  private async applyEngineResultLocked(
    job: RecoJob,
    result: EngineResult,
  ): Promise<void> {
    if (result.status === 'DONE') {
      try {
        let generationId: string | null = null;
        let exhibitorCount: number | null = null;
        let recommendationCount: number | null = null;
        if (result.recommendationsPath) {
          // Progression de la phase d'import EN BASE (le moteur est déjà à 100 %) :
          // remontée live de l'avancement vers le front (setup + page admin).
          const onProgress = this.importProgressUpdater(job.id);
          await onProgress({
            phase: 'Rafraîchissement de la taxonomie',
            percent: 1,
          });
          // Rafraîchit la taxonomie session AVANT l'import des exposants, qui résout
          // implantation/catégorie/domaine contre expo_taxonomy_term.
          await this.refreshSessionTaxonomy(job.sessionId);
          const summary = await this.importer.importFromDir(
            path.dirname(result.recommendationsPath),
            result.cataloguePath,
            job.sessionId,
            onProgress,
          );
          generationId = summary.generationId;
          exhibitorCount = summary.exhibitorCount;
          recommendationCount = summary.recommendationCount;

          // Les groupes dérivent du catalogue (datalake) qui vient d'être ré-importé.
          // On les ré-aligne ici pour qu'ils restent cohérents (nouveaux code_marketing,
          // produits rattachés). Best-effort, ne fait jamais échouer le recalcul des scores.
          // Palier GROUPS_START : bascule « import des données → provisionnement des
          // groupes ». Le suivi setup s'en sert pour clôturer l'étape IMPORT et ouvrir
          // l'étape GROUPS (cf. SessionSetupService). L'enrichissement LLM (le plus long)
          // remonte ensuite une progression fine sur la bande GROUPS_START→GROUPS_END.
          await onProgress({
            phase: 'Provisionnement des groupes produits',
            percent: RECO_IMPORT_PROGRESS.GROUPS_START,
          });
          await this.reprovisionGroupsAfterImport(
            job.sessionId,
            async (groupsDone, groupsTotal) => {
              const { GROUPS_START, GROUPS_END } = RECO_IMPORT_PROGRESS;
              const ratio = groupsTotal > 0 ? groupsDone / groupsTotal : 1;
              await onProgress({
                phase:
                  groupsTotal > 0
                    ? `Provisionnement des groupes produits (${groupsDone}/${groupsTotal})`
                    : 'Provisionnement des groupes produits',
                percent: GROUPS_START + ratio * (GROUPS_END - GROUPS_START),
              });
            },
          );
        }
        await this.prisma.recoJob.update({
          where: { id: job.id },
          data: {
            status: 'DONE',
            phase: 'done',
            percent: 100,
            engineJobId: result.engineJobId ?? job.engineJobId,
            recommendationsPath: result.recommendationsPath ?? null,
            priorisationPath: result.priorisationPath ?? null,
            productScoreGenerationId: generationId,
            exhibitorCount,
            recommendationCount,
            finishedAt: new Date(),
            importedAt: new Date(),
          },
        });
        this.logger.log(
          `RecoJob ${job.id} terminé + importé (génération ${generationId}).`,
        );

        // Cycle de vie des tâches Salesforce après recalcul des scores.
        // Isolé : un échec SF ne doit JAMAIS faire basculer le RecoJob en ERROR
        // (l'import des scores a réussi). On logue seulement.
        if (generationId) {
          await this.runSfTaskSyncAfterImport(
            job.id,
            generationId,
            job.triggeredBy,
          );
        }
      } catch (e) {
        await this.prisma.recoJob.update({
          where: { id: job.id },
          data: {
            status: 'ERROR',
            error: `Import échoué : ${String(e)}`,
            finishedAt: new Date(),
          },
        });
        this.logger.error(`RecoJob ${job.id} import échoué : ${String(e)}`);
      }
      return;
    }

    if (result.status === 'ERROR') {
      await this.prisma.recoJob.update({
        where: { id: job.id },
        data: {
          status: 'ERROR',
          error: result.error ?? 'Erreur moteur',
          finishedAt: new Date(),
        },
      });
      return;
    }

    // Progression intermédiaire
    await this.prisma.recoJob.update({
      where: { id: job.id },
      data: {
        phase: result.phase ?? job.phase,
        percent: result.percent ?? job.percent,
      },
    });
  }

  /**
   * Rafraîchit la taxonomie de la session (`expo_taxonomy_term`) depuis le DataLake
   * + traduction EN (cache disque) avant l'import des exposants.
   *
   * Upsert UNIQUEMENT la table : on ne réécrit pas l'artefact versionné
   * `taxonomy.json` (seed offline). Au runtime la source de vérité est la table ;
   * le fichier reste un seed mis à jour délibérément via `data:provision-session`
   * puis commité (sinon chaque recalcul salirait le clone et bloquerait le ff-merge).
   *
   * Best-effort : un échec ne fait JAMAIS basculer le recalcul en ERROR — l'import
   * s'appuiera sur la taxonomie déjà en base. Si la table est vide (tout premier
   * déploiement) et que le refresh échoue, c'est l'import exposants qui lèvera
   * ensuite, avec un message explicite invitant à régénérer la taxonomie.
   */
  private async refreshSessionTaxonomy(sessionId: string): Promise<void> {
    try {
      const session = await this.prisma.expoSession.findUnique({
        where: { id: sessionId },
        select: { dataLakeSessionLabel: true },
      });
      if (!session) {
        this.logger.warn(
          `Refresh taxonomie ignoré : session ${sessionId} introuvable`,
        );
        return;
      }
      const artifact = await generateTaxonomyArtifact(
        sessionId,
        session.dataLakeSessionLabel,
        { onLog: (msg) => this.logger.log(msg) },
      );
      const termCount = await upsertTaxonomyArtifact(this.prisma, artifact);
      this.logger.log(
        `Taxonomie rafraîchie : ${termCount} terme(s) pour la session ${sessionId} (table uniquement, artefact non réécrit)`,
      );
    } catch (e) {
      this.logger.error(
        `Refresh taxonomie échoué (session ${sessionId}) : ${String(e)} — ` +
          'import sur la taxonomie existante',
      );
    }
  }

  /**
   * Ré-provisionne les groupes produits après un import reco réussi.
   *
   * Les groupes sont construits depuis le catalogue datalake : comme le recalcul vient
   * d'en ré-importer une nouvelle version, on reconstruit les seeds + on ré-attache les
   * produits pour que les groupes restent alignés (apparition/disparition de
   * `code_marketing`, produits orphelins). Sans ce recalage, un provisioning initial fait
   * pendant un refresh ETL partiel resterait figé (l'étape `groups` du setup est
   * court-circuitée tant que l'artefact disque existe).
   *
   * L'enrichissement LLM réutilise le cache disque (`force: false`) : aucun appel LLM
   * quand les groupes n'ont pas changé ; seuls les groupes nouveaux ou dont les codes
   * produits ont bougé sont régénérés.
   *
   * Best-effort : un échec ne fait JAMAIS basculer le RecoJob en ERROR (l'import des
   * scores a réussi). On logue seulement.
   */
  private async reprovisionGroupsAfterImport(
    sessionId: string,
    onProgress?: (done: number, total: number) => void | Promise<void>,
  ): Promise<void> {
    try {
      const session = await this.prisma.expoSession.findUnique({
        where: { id: sessionId },
        select: { dataLakeSessionLabel: true },
      });
      if (!session) {
        this.logger.warn(
          `Re-provision groupes ignorée : session ${sessionId} introuvable`,
        );
        return;
      }
      const res = await provisionGroupsForSession(
        this.prisma,
        sessionId,
        session.dataLakeSessionLabel,
        {
          importToDb: true,
          force: false,
          enrichRows: (p, rows, opts) => enrichProductGroupRows(p, rows, opts),
          onLog: (msg) => this.logger.log(msg),
          onProgress,
        },
      );
      this.logger.log(
        `Groupes ré-provisionnés (session ${sessionId}) : ${res.seedCount} seed(s), ${res.imported} importé(s) en base.`,
      );
    } catch (e) {
      this.logger.error(
        `Re-provision groupes échouée (session ${sessionId}) : ${String(e)} — RecoJob reste DONE`,
      );
    }
  }

  /**
   * Suivi de la sync SF post-import (indicateur séparé du statut DONE du job).
   *
   * Point de garde principal : c'est ici que passe TOUT déclencheur d'import (bouton
   * « Ajouter » de /manage-sessions, « Recalculer » de /admin, webhook moteur, cron 5h UTC).
   * Un salon dont la synchro n'est pas explicitement autorisée n'écrit rien dans Salesforce
   * et la raison est visible dans le suivi du job — jamais un saut silencieux.
   */
  private async runSfTaskSyncAfterImport(
    recoJobId: string,
    generationId: string,
    triggeredBy: string,
  ): Promise<void> {
    const job = await this.prisma.recoJob.findUnique({
      where: { id: recoJobId },
      select: { sessionId: true },
    });

    if (
      !job?.sessionId ||
      !(await isSfTaskSyncEnabledForSession(this.prisma, job.sessionId))
    ) {
      const message = sfTaskSyncDisabledMessage(job?.sessionId ?? '—');
      this.logger.log(`RecoJob ${recoJobId} : ${message}`);
      await this.prisma.recoJob.update({
        where: { id: recoJobId },
        data: {
          sfSyncStatus: 'SKIPPED',
          sfSyncMessage: message,
          sfSyncStartedAt: new Date(),
          sfSyncFinishedAt: new Date(),
        },
      });
      return;
    }

    const sfRunningMessage = 'Génération des tâches Salesforce…';
    await this.prisma.recoJob.update({
      where: { id: recoJobId },
      data: {
        sfSyncStatus: 'RUNNING',
        sfSyncMessage: sfRunningMessage,
        sfSyncStartedAt: new Date(),
        sfSyncFinishedAt: null,
        sfTasksCreated: null,
        sfTasksUpdated: null,
        sfTasksSkipped: null,
      },
    });

    try {
      const outcome = await this.sfAutoSync.syncForLatestGeneration({
        recoJobId,
        productScoreGenerationId: generationId,
        sessionId: job.sessionId,
        trigger: triggeredBy === 'CRON' ? 'CRON' : 'AUTO',
      });
      if (outcome.status === 'skipped') {
        await this.prisma.recoJob.update({
          where: { id: recoJobId },
          data: {
            sfSyncStatus: 'SKIPPED',
            sfSyncMessage: outcome.message,
            sfSyncFinishedAt: new Date(),
          },
        });
        return;
      }

      const { created, updated, skipped } = outcome.result.summary;
      await this.prisma.recoJob.update({
        where: { id: recoJobId },
        data: {
          sfSyncStatus: 'DONE',
          sfSyncMessage: `${created} créée(s), ${updated} mise(s) à jour, ${skipped} ignorée(s)`,
          sfSyncFinishedAt: new Date(),
          sfTasksCreated: created,
          sfTasksUpdated: updated,
          sfTasksSkipped: skipped,
        },
      });
    } catch (e) {
      this.logger.error(
        `Sync tâches SF post-import échouée (RecoJob ${recoJobId}) : ${String(e)} — RecoJob reste DONE`,
      );
      await this.prisma.recoJob.update({
        where: { id: recoJobId },
        data: {
          sfSyncStatus: 'ERROR',
          sfSyncMessage: String(e),
          sfSyncFinishedAt: new Date(),
        },
      });
    }
  }
}
