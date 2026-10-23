import {
  extractToolReferences,
  referenceUrls,
} from './mistral-web-references.util';

// Payload représentatif de la forme documentée de l'API Conversations Mistral.
const SAMPLE_OUTPUTS = [
  {
    type: 'tool.execution',
    name: 'web_search',
    arguments: '{"query":"HOYA lancement"}',
  },
  {
    type: 'message.output',
    content: [
      { type: 'text', text: 'Voici les actualités récentes.' },
      {
        type: 'tool_reference',
        tool: 'web_search',
        title: 'Acuité',
        url: 'https://www.acuite.fr/article-1',
        source: 'Acuité',
        favicon: 'https://www.acuite.fr/favicon.ico',
      },
      {
        type: 'tool_reference',
        tool: 'web_search',
        title: 'Vision Monday',
        url: 'https://www.visionmonday.com/article-2',
        source: 'Vision Monday',
      },
    ],
  },
];

describe('extractToolReferences', () => {
  it('extrait les chunks tool_reference du message.output', () => {
    const refs = extractToolReferences(SAMPLE_OUTPUTS);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toEqual({
      url: 'https://www.acuite.fr/article-1',
      title: 'Acuité',
      tool: 'web_search',
      source: 'Acuité',
    });
  });

  it('ignore les chunks texte et les entrées tool.execution', () => {
    const refs = extractToolReferences(SAMPLE_OUTPUTS);
    expect(refs.every((r) => r.tool === 'web_search')).toBe(true);
  });

  it('tolère une url absente (null) sans planter', () => {
    const refs = extractToolReferences([
      {
        type: 'message.output',
        content: [{ type: 'tool_reference', tool: 'web_search', title: 'X' }],
      },
    ]);
    expect(refs).toHaveLength(1);
    expect(refs[0].url).toBeNull();
  });

  it('retourne [] quand content est une string (pas de chunks)', () => {
    expect(
      extractToolReferences([{ type: 'message.output', content: 'texte' }]),
    ).toEqual([]);
  });

  it('retourne [] sans message.output', () => {
    expect(
      extractToolReferences([{ type: 'tool.execution', content: [] }]),
    ).toEqual([]);
    expect(extractToolReferences([])).toEqual([]);
  });
});

describe('referenceUrls', () => {
  it('ne garde que les URLs non-nulles', () => {
    const refs = extractToolReferences([
      {
        type: 'message.output',
        content: [
          {
            type: 'tool_reference',
            tool: 'web_search',
            url: 'https://a.fr/x',
          },
          { type: 'tool_reference', tool: 'web_search', url: null },
        ],
      },
    ]);
    expect(referenceUrls(refs)).toEqual(['https://a.fr/x']);
  });
});
