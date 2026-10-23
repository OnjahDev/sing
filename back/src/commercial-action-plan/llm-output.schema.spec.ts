import { llmOutputSchema } from './llm-output.schema';

const validPayload = {
  schemaVersion: 1,
  locale: 'fr-FR',
  brief1: 'paragraphe 1',
  brief2: 'paragraphe 2',
  brief3: {
    contact: 'Marie Dupont',
    callAngle: "Angle d'appel",
    productPitches: [
      {
        productId: 'P1',
        name: 'Bannière web',
        argument: 'Renforcez votre visibilité',
      },
    ],
  },
};

describe('llmOutputSchema', () => {
  it('accepte un payload conforme', () => {
    expect(() => llmOutputSchema.parse(validPayload)).not.toThrow();
  });

  it('rejette schemaVersion ≠ 1', () => {
    expect(() =>
      llmOutputSchema.parse({ ...validPayload, schemaVersion: 2 }),
    ).toThrow();
  });

  it('rejette brief1 vide', () => {
    expect(() =>
      llmOutputSchema.parse({ ...validPayload, brief1: '' }),
    ).toThrow();
  });

  it('rejette brief3.productPitches vide', () => {
    expect(() =>
      llmOutputSchema.parse({
        ...validPayload,
        brief3: { ...validPayload.brief3, productPitches: [] },
      }),
    ).toThrow();
  });

  it('rejette un productPitch sans productId', () => {
    expect(() =>
      llmOutputSchema.parse({
        ...validPayload,
        brief3: {
          ...validPayload.brief3,
          productPitches: [{ productId: '', name: 'X', argument: 'Y' }],
        },
      }),
    ).toThrow();
  });

  it('rejette un champ supplémentaire en mode strict ? (non — additif autorisé par défaut)', () => {
    // Zod par défaut n'enforce pas strict() ; les champs extras passent. C'est OK :
    // on ne veut pas casser si l'API LLM ajoute un champ.
    expect(() =>
      llmOutputSchema.parse({ ...validPayload, extra: 'ignoré' }),
    ).not.toThrow();
  });

  it('accepte brief2 sous forme de tableau d’actus structurées', () => {
    const parsed = llmOutputSchema.parse({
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
    expect(() => llmOutputSchema.parse(rest)).toThrow();
  });
});
