import { Body, Controller, HttpCode, Logger, Post } from '@nestjs/common';
import { RecoJobService } from './reco-job.service';

/** Payload posté par le moteur vas_recommender à la fin d'un job. */
type CallbackPayload = {
  job_id?: string;
  ref?: string; // id du RecoJob côté back
  status?: string;
  output?: {
    recommendations?: string | null;
    priorisation?: string | null;
    catalogue?: string | null;
  };
  error?: string | null;
};

/**
 * Webhook interne (réseau back↔engine) — **auth déférée** (non exposé via nginx public).
 * Idempotent. Le filet de sécurité (poll de réconciliation) couvre les webhooks manqués.
 */
@Controller('api/internal')
export class RecoWebhookController {
  private readonly logger = new Logger(RecoWebhookController.name);

  constructor(private readonly jobs: RecoJobService) {}

  @Post('reco-jobs/callback')
  @HttpCode(202)
  callback(@Body() body: CallbackPayload): { ok: boolean } {
    if (!body?.ref) {
      this.logger.warn('Callback reco sans ref — ignoré');
      return { ok: false };
    }
    // Ack immédiat (202) SANS attendre l'import : il est lourd (~20s) et dépasse le
    // timeout du POST côté moteur (15s). On lance le traitement en tâche de fond ;
    // applyEngineResult est idempotent, gère ses propres erreurs (→ RecoJob ERROR) et
    // est protégé contre la concurrence. Le filet reconcile rattrape un échec total.
    void this.jobs
      .applyEngineResult(body.ref, {
        engineJobId: body.job_id ?? null,
        status: body.status,
        recommendationsPath: body.output?.recommendations ?? null,
        priorisationPath: body.output?.priorisation ?? null,
        cataloguePath: body.output?.catalogue ?? null,
        error: body.error ?? null,
      })
      .catch((e) =>
        this.logger.error(
          `applyEngineResult(${body.ref}) en tâche de fond a échoué : ${String(e)}`,
        ),
      );
    return { ok: true };
  }
}
