import { z } from 'zod';
import { COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION } from './commercial-action-plan-content.types';
import { briefTextSchema } from './brief-text.schema';

export const llmBrief1OutputSchema = z.object({
  schemaVersion: z.literal(COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION),
  locale: z.string().min(2),
  brief1: briefTextSchema,
});

export type LlmBrief1Output = z.infer<typeof llmBrief1OutputSchema>;
