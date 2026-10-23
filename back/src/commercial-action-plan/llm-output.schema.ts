import { z } from 'zod';
import { COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION } from './commercial-action-plan-content.types';
import { brief3Schema, briefTextSchema } from './brief-text.schema';

export { normalizeBriefTextField } from './brief-text.schema';

/** Schéma legacy (mono-appel) — conservé pour compat tests / anciens flux. */
export const llmOutputSchema = z.object({
  schemaVersion: z.literal(COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION),
  locale: z.string().min(2),
  brief1: briefTextSchema,
  brief2: briefTextSchema,
  brief3: brief3Schema,
});

export type LlmStructuredOutput = z.infer<typeof llmOutputSchema>;
