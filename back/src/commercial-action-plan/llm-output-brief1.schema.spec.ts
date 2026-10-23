import { llmBrief1OutputSchema } from './llm-output-brief1.schema';

const validPayload = {
  schemaVersion: 1,
  locale: 'fr-FR',
  brief1: 'paragraphe 1',
};

describe('llmBrief1OutputSchema', () => {
  it('accepte un payload conforme', () => {
    expect(() => llmBrief1OutputSchema.parse(validPayload)).not.toThrow();
  });

  it('rejette schemaVersion ≠ 1', () => {
    expect(() =>
      llmBrief1OutputSchema.parse({ ...validPayload, schemaVersion: 2 }),
    ).toThrow();
  });

  it('rejette brief1 vide', () => {
    expect(() =>
      llmBrief1OutputSchema.parse({ ...validPayload, brief1: '' }),
    ).toThrow();
  });

  it('rejette locale absente', () => {
    const { locale, ...rest } = validPayload;
    void locale;
    expect(() => llmBrief1OutputSchema.parse(rest)).toThrow();
  });
});
