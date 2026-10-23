import { z } from 'zod';
import { COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION } from './commercial-action-plan-content.types';

/**
 * Sortie LLM du mail de relance (Brief 4). Le destinataire n'est pas produit
 * par le LLM : il est fourni par la plateforme depuis la fiche exposant.
 */
export const llmMailOutputSchema = z.object({
  schemaVersion: z.literal(COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION),
  locale: z.string().min(2),
  mail: z.object({
    subject: z.string().min(1),
    body: z.string().min(1),
  }),
});

export type LlmMailOutput = z.infer<typeof llmMailOutputSchema>;
