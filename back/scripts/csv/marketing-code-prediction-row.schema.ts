import { z } from 'zod';

export const marketingCodePredictionCsvRowSchema = z.object({
  nom_produit: z.string().trim().min(1),
  code_marketing: z.string().trim().min(1),
  methode: z.string().trim().optional(),
  vote: z.string().trim().optional(),
});

export type MarketingCodePredictionCsvRow = z.infer<
  typeof marketingCodePredictionCsvRowSchema
>;
