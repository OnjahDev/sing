import { z } from 'zod';

/**
 * Verdict for one candidate domain, produced by the curation LLM of the sector
 * source discovery. Soft fields are `nullish` so a single malformed row never
 * rejects the whole batch (same tolerance as `article-relevance.schema.ts`).
 */
export const sectorSourceVerdictSchema = z.object({
  /** Root domain echoed by the LLM (re-normalized in code, defensively). */
  domain: z.string(),
  /** True if the domain is a genuine, credible sector source worth keeping. */
  keep: z.boolean(),
  /** Source kind (presse_pro | salon | federation | corporate | institut | annuaire | autre). */
  type: z.string().nullish(),
  /** Geographic relevance. */
  zone: z.enum(['FR', 'INTL']).nullish(),
  /** Short credibility justification (kept for logs/diagnostics, not persisted). */
  reason: z.string().nullish(),
});

export const sectorSourceCurationOutputSchema = z.object({
  sources: z.array(sectorSourceVerdictSchema),
});

export type SectorSourceVerdict = z.infer<typeof sectorSourceVerdictSchema>;
export type SectorSourceCurationOutput = z.infer<
  typeof sectorSourceCurationOutputSchema
>;
