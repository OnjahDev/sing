import { llmBrief2OutputSchema } from './llm-output-brief2.schema';

const validPayload = {
  schemaVersion: 1,
  locale: 'fr-FR',
  brief2: 'paragraphe 2',
};

describe('llmBrief2OutputSchema', () => {
  it('accepte un payload conforme', () => {
    expect(() => llmBrief2OutputSchema.parse(validPayload)).not.toThrow();
  });

  it('rejette schemaVersion ≠ 1', () => {
    expect(() =>
      llmBrief2OutputSchema.parse({ ...validPayload, schemaVersion: 2 }),
    ).toThrow();
  });

  it('accepte brief2 sous forme de tableau d’actus structurées', () => {
    const parsed = llmBrief2OutputSchema.parse({
      ...validPayload,
      brief2: [
        {
          source: 'Vision Monday',
          date: 'mai 2026',
          title: 'Lancement produit',
          summary: 'Résumé factuel de l’actualité.',
          url: 'https://www.visionmonday.com/article',
        },
        'Peu de signaux publics',
      ],
    });

    expect(parsed.brief2).toContain('Vision Monday · mai 2026');
    expect(parsed.brief2).toContain('Peu de signaux publics');
  });

  it('rejette locale absente', () => {
    const { locale, ...rest } = validPayload;
    void locale;
    expect(() => llmBrief2OutputSchema.parse(rest)).toThrow();
  });
});
