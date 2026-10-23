import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { RecoJob } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../session/session.service';
import { RecoJobConfig } from './reco-job.config';
import { RecoJobService } from './reco-job.service';

type EngineJobResponse = { id: string; phase?: string; percent?: number };

/** Déclenche un calcul de reco : crée un RecoJob et poste au moteur (back orchestrateur). */
@Injectable()
export class RecoTriggerService {
  private readonly logger = new Logger(RecoTriggerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: RecoJobConfig,
    private readonly jobs: RecoJobService,
    private readonly sessions: SessionService,
  ) {}

  async trigger(opts: {
    triggeredBy: 'CRON' | 'ADMIN';
    userId?: string | null;
    sessionId?: string | null;
  }): Promise<RecoJob> {
    if (!this.config.hasEngine()) {
      throw new ServiceUnavailableException(
        'Moteur de recommandation non configuré (VAS_RECOMMENDER_URL).',
      );
    }

    const sessionId = opts.sessionId?.trim() || defaultSessionIdFromEnv();
    const resolved = await this.sessions.resolve(sessionId);

    const existing = await this.jobs.findActive(sessionId);
    if (existing) {
      throw new ConflictException(
        `Un calcul est déjà en cours pour la session ${sessionId} (job ${existing.id}, statut ${existing.status}).`,
      );
    }

    const job = await this.prisma.recoJob.create({
      data: {
        status: 'PENDING',
        triggeredBy: opts.triggeredBy,
        triggeredByUserId: opts.userId ?? null,
        session: { connect: { id: sessionId } },
      },
    });

    try {
      const engine = await this.postJob(job.id, resolved);
      return await this.prisma.recoJob.update({
        where: { id: job.id },
        data: {
          engineJobId: engine.id,
          status: 'RUNNING',
          startedAt: new Date(),
          phase: engine.phase ?? 'queued',
          percent: engine.percent ?? 0,
        },
      });
    } catch (e) {
      await this.prisma.recoJob.update({
        where: { id: job.id },
        data: {
          status: 'ERROR',
          error: `Déclenchement échoué : ${String(e)}`,
          finishedAt: new Date(),
        },
      });
      throw new ServiceUnavailableException(
        `Impossible de joindre le moteur : ${String(e)}`,
      );
    }
  }

  private async postJob(
    recoJobId: string,
    resolved: Awaited<ReturnType<SessionService['resolve']>>,
  ): Promise<EngineJobResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(`${this.config.recommenderUrl}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_url: this.config.callbackUrl,
          ref: recoJobId,
          session: resolved.dataLakeSessionLabel,
          session_code_analytique: resolved.codeAnalytique,
          session_slug: resolved.sessionId,
          salon_name: resolved.salonName,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as EngineJobResponse;
    } finally {
      clearTimeout(timer);
    }
  }
}
