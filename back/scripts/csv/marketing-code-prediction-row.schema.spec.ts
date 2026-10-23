import { marketingCodePredictionCsvRowSchema } from './marketing-code-prediction-row.schema';

describe('marketingCodePredictionCsvRowSchema', () => {
  it('accepte une ligne du CSV prediction_codemarketing', () => {
    const parsed = marketingCodePredictionCsvRowSchema.safeParse({
      nom_produit: 'Etagère Beri - Noir',
      code_marketing: 'VSPESAT',
      methode: 'openrouter_llm_v2',
      vote: 'unsure',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejette un code marketing vide', () => {
    const parsed = marketingCodePredictionCsvRowSchema.safeParse({
      nom_produit: 'Produit X',
      code_marketing: '',
    });
    expect(parsed.success).toBe(false);
  });
});
