import { Injectable } from '@nestjs/common';
import { z } from 'zod';

/** URL optionnelle : chaîne vide → undefined. */
const optUrl = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().url().optional(),
);

const envSchema = z.object({
  // Base URL du moteur vas_recommender (ex. http://127.0.0.1:8000 en dev).
  VAS_RECOMMENDER_URL: optUrl,
  // URL de callback (webhook) du back, transmise au moteur (ex. http://127.0.0.1:3000/api/internal/reco-jobs/callback).
  VAS_RECOMMENDER_CALLBACK_URL: optUrl,
  VAS_RECOMMENDER_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
});

/**
 * Configuration de liaison back ↔ moteur vas_recommender (env, validée par Zod).
 * Auth déférée (réseau interne) — pas de secret pour l'instant.
 */
@Injectable()
export class RecoJobConfig {
  readonly recommenderUrl?: string;
  readonly callbackUrl?: string;
  readonly timeoutMs: number;

  constructor() {
    const parsed = envSchema.parse({
      VAS_RECOMMENDER_URL: process.env.VAS_RECOMMENDER_URL,
      VAS_RECOMMENDER_CALLBACK_URL: process.env.VAS_RECOMMENDER_CALLBACK_URL,
      VAS_RECOMMENDER_TIMEOUT_MS: process.env.VAS_RECOMMENDER_TIMEOUT_MS,
    });
    this.recommenderUrl = parsed.VAS_RECOMMENDER_URL;
    this.callbackUrl = parsed.VAS_RECOMMENDER_CALLBACK_URL;
    this.timeoutMs = parsed.VAS_RECOMMENDER_TIMEOUT_MS;
  }

  hasEngine(): boolean {
    return (
      typeof this.recommenderUrl === 'string' && this.recommenderUrl.length > 0
    );
  }
}
