import { TavilySearchProvider } from './tavily-search.provider';
import type { NewsSearchConfigService } from './news-search.config';

/**
 * Stub complet de la config : les valeurs `sectorDiscovery*` reprennent les défauts du
 * schéma d'environnement (cf. `news-search.config.ts`). Elles ne servent pas au provider
 * Tavily lui-même, mais leur absence rendait l'objet non assignable à
 * `NewsSearchConfigService` une fois étalé avec un `Partial`.
 */
function fakeConfig(
  overrides: Partial<NewsSearchConfigService> = {},
): NewsSearchConfigService {
  return {
    tavilyApiKey: 'tvly-test',
    tavilyBaseUrl: 'https://api.tavily.com',
    maxResults: 10,
    timeoutMs: 15000,
    sectorDiscoveryEnabled: true,
    sectorDiscoveryMaxQueries: 8,
    sectorDiscoveryTavilyMaxResults: 20,
    sectorDiscoveryCandidates: 50,
    sectorDiscoveryMaxDomains: 25,
    hasApiKey: () => true,
    ...overrides,
  };
}

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: () => Promise.resolve(body),
    // Le provider lit `response.text()` sur le chemin d'erreur (détail Tavily) :
    // le mock doit l'exposer, sinon « response.text is not a function ».
    text: () => Promise.resolve(typeof body === 'string' ? body : ''),
  } as unknown as Response;
}

describe('TavilySearchProvider', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('mappe les résultats Tavily vers NewsSearchResult', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse({
        results: [
          {
            url: 'https://www.acuite.fr/article-1',
            title: 'HOYA lance MiYOSMART',
            content: 'Résumé court.',
            published_date: '2026-02-10',
          },
        ],
      }),
    );

    const provider = new TavilySearchProvider(fakeConfig());
    const results = await provider.search('HOYA Vision Care');

    expect(results).toEqual([
      {
        url: 'https://www.acuite.fr/article-1',
        title: 'HOYA lance MiYOSMART',
        publishedDate: '2026-02-10',
        snippet: 'Résumé court.',
      },
    ]);
  });

  it('ignore les lignes sans url et tolère les champs absents', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse({
        results: [{ title: 'sans url' }, { url: 'https://b.fr/x' }],
      }),
    );

    const results = await new TavilySearchProvider(fakeConfig()).search('x');
    expect(results).toEqual([
      {
        url: 'https://b.fr/x',
        title: null,
        publishedDate: null,
        snippet: null,
      },
    ]);
  });

  it('lève une erreur claire si la clé API est absente', async () => {
    const provider = new TavilySearchProvider(
      fakeConfig({ hasApiKey: () => false }),
    );
    await expect(provider.search('x')).rejects.toThrow(/TAVILY_API_KEY/);
  });

  it('lève une erreur sur réponse non-2xx', async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({}, false, 401));
    await expect(
      new TavilySearchProvider(fakeConfig()).search('x'),
    ).rejects.toThrow(/HTTP 401/);
  });

  it('interroge topic=news avec days par défaut', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(jsonResponse({ results: [] }));
    global.fetch = fetchMock;

    await new TavilySearchProvider(fakeConfig()).search('x');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      topic?: string;
      days?: number;
    };
    expect(body.topic).toBe('news');
    expect(body.days).toBe(365);
  });

  it('en topic=general, ne transmet pas days (fraîcheur filtrée en aval)', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(jsonResponse({ results: [] }));
    global.fetch = fetchMock;

    await new TavilySearchProvider(fakeConfig()).search('x', {
      topic: 'general',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      topic?: string;
      days?: number;
    };
    expect(body.topic).toBe('general');
    expect(body.days).toBeUndefined();
  });

  it('transmet include_domains quand des domaines sont fournis', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(jsonResponse({ results: [] }));
    global.fetch = fetchMock;

    await new TavilySearchProvider(fakeConfig()).search('x', {
      includeDomains: ['hoyavision.com'],
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      include_domains?: string[];
    };
    expect(body.include_domains).toEqual(['hoyavision.com']);
  });
});
