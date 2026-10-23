import { z } from 'zod';
import { COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION } from './commercial-action-plan-content.types';
import { brief3Schema } from './brief-text.schema';

export const llmPitchOutputSchema = z.object({
  schemaVersion: z.literal(COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION),
  locale: z.string().min(2),
  brief3: brief3Schema,
});

export type LlmPitchOutput = z.infer<typeof llmPitchOutputSchema>;
