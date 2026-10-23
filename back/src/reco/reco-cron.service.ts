import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression, Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../session/session.service';
import { RecoJobConfig } from './reco-job.config';
import { RecoJobService } from './reco-job.service';
import { RecoTriggerService } from './reco-trigger.service';

@Injectable()
export class RecoCronService {
  private readonly logger = new Logger(RecoCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly config: RecoJobConfig,
    private readonly trigger: RecoTriggerService,
    private readonly jobs: RecoJobService,
  ) {}

  /**
   * Rafraîchissement quotidien des recommandations — tous les jours à 05:00 UTC.
   * PAS à minuit : le datalake est en plein refresh ETL nocturne autour de minuit UTC
   * (table `ventes` momentanément vide) → 05:00 laisse une large marge après l'ETL.
   */
  @Cron(CronExpression.EVERY_DAY_AT_5AM, {
    name: 'reco-daily',
    timeZone: 'UTC',
  })
  async daily(): Promise<void> {
    if (!this.config.hasEngine()) {
      this.logger.debug('Cron reco ignoré (moteur non configuré).');
      return;
    }

    const activeSessions = await this.sessions.listActive();
    if (activeSessions.length === 0) {
      this.logger.debug('Cron reco ignoré (aucune session active).');
      return;
    }

    for (const session of activeSessions) {
      try {
        const job = await this.trigger.trigger({
          triggeredBy: 'CRON',
          sessionId: session.id,
        });
        this.logger.log(
          `Cron reco : job ${job.id} déclenché pour la session ${session.id}.`,
        );
      } catch (e) {
        this.logger.warn(
          `Cron reco non déclenché pour ${session.id} : ${String(e)}`,
        );
      }
    }
  }

  /** Filet de sécurité : rattrape les webhooks manqués en interrogeant le moteur. */
  @Interval(120_000)
  async reconcile(): Promise<void> {
    if (!this.config.hasEngine()) {
      return;
    }
    const active = await this.prisma.recoJob.findMany({
      where: {
        status: { in: ['PENDING', 'RUNNING'] },
        engineJobId: { not: null },
      },
    });
    for (const job of active) {
      try {
        await this.jobs.syncFromEngine(job.id);
      } catch (e) {
        this.logger.debug(`reconcile ${job.id} : ${String(e)}`);
      }
    }
  }
}
