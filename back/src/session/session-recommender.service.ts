import { Injectable, Logger } from '@nestjs/common';
import type { ResolvedSession } from './session.types';

/**
 * Notifie le moteur `vas_recommender` des événements de cycle de vie d'une session.
 *
 * Appel **best-effort** : une indisponibilité du moteur ne doit pas faire échouer
 * la création de session côté back (réseau interne, auth déférée — cf. RecoJobConfig).
 */
@Injectable()
export class SessionRecommenderService {
  private readonly logger = new Logger(SessionRecommenderService.name);
  private readonly recommenderUrl?: string;
  private readonly timeoutMs: number;

  constructor() {
    const url = process.env.VAS_RECOMMENDER_URL?.trim();
    this.recommenderUrl = url || undefined;
    this.timeoutMs = Number(process.env.VAS_RECOMMENDER_TIMEOUT_MS) || 30000;
  }

  /** POST /sessions — provisionne ou reprovisionne les entrées recommender (best-effort). */
  async ensureSessionInputs(
    session: ResolvedSession,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.recommenderUrl) {
      this.logger.debug(
        'VAS_RECOMMENDER_URL non configurée — provision recommender ignorée.',
      );
      return { ok: false, error: 'Moteur vas_recommender non configuré.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.recommenderUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session: session.dataLakeSessionLabel,
          session_code_analytique: session.codeAnalytique,
          session_slug: session.sessionId,
          salon_name: session.salonName,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(
          detail ? `HTTP ${res.status} — ${detail}` : `HTTP ${res.status}`,
        );
      }
      this.logger.log(
        `Entrées recommender provisionnées pour la session ${session.sessionId}.`,
      );
      return { ok: true };
    } catch (e) {
      const error = String(e);
      this.logger.warn(
        `Provision recommender (session ${session.sessionId}) échouée : ${error}`,
      );
      return { ok: false, error };
    } finally {
      clearTimeout(timer);
    }
  }

  /** @deprecated Préférer ensureSessionInputs. */
  async notifySessionCreated(session: ResolvedSession): Promise<void> {
    await this.ensureSessionInputs(session);
  }
}
