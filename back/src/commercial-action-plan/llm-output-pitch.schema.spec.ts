import { llmPitchOutputSchema } from './llm-output-pitch.schema';

const validPayload = {
  schemaVersion: 1,
  locale: 'fr-FR',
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

describe('llmPitchOutputSchema', () => {
  it('accepte un payload conforme', () => {
    expect(() => llmPitchOutputSchema.parse(validPayload)).not.toThrow();
  });

  it('rejette schemaVersion ≠ 1', () => {
    expect(() =>
      llmPitchOutputSchema.parse({ ...validPayload, schemaVersion: 2 }),
    ).toThrow();
  });

  it('rejette brief3.productPitches vide', () => {
    expect(() =>
      llmPitchOutputSchema.parse({
        ...validPayload,
        brief3: { ...validPayload.brief3, productPitches: [] },
      }),
    ).toThrow();
  });

  it('rejette un productPitch sans productId', () => {
    expect(() =>
      llmPitchOutputSchema.parse({
        ...validPayload,
        brief3: {
          ...validPayload.brief3,
          productPitches: [{ productId: '', name: 'X', argument: 'Y' }],
        },
      }),
    ).toThrow();
  });

  it('rejette locale absente', () => {
    const { locale, ...rest } = validPayload;
    void locale;
    expect(() => llmPitchOutputSchema.parse(rest)).toThrow();
  });
});
