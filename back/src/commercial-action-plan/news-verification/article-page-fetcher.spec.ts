import { ArticlePageFetcher } from './article-page-fetcher';

type FakeResponseInit = {
  ok?: boolean;
  status?: number;
  contentType?: string;
  contentLength?: string;
  body?: string;
  url?: string;
};

function fakeResponse(init: FakeResponseInit): Response {
  const headers = new Map<string, string>();
  if (init.contentType) headers.set('content-type', init.contentType);
  if (init.contentLength) headers.set('content-length', init.contentLength);
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    url: init.url ?? 'https://exemple.com/a',
    headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
    text: () => Promise.resolve(init.body ?? ''),
  } as unknown as Response;
}

describe('ArticlePageFetcher', () => {
  const fetcher = new ArticlePageFetcher();
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('retourne le HTML pour une réponse 200 HTML', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      fakeResponse({
        contentType: 'text/html; charset=utf-8',
        body: '<html>ok</html>',
        url: 'https://exemple.com/final',
      }),
    );

    const page = await fetcher.fetch('https://exemple.com/a');
    expect(page).not.toBeNull();
    expect(page?.html).toBe('<html>ok</html>');
    expect(page?.finalUrl).toBe('https://exemple.com/final');
  });

  it('retourne null sur un statut non-2xx (garde-fou HTTP 200)', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(fakeResponse({ ok: false, status: 404 }));
    expect(await fetcher.fetch('https://exemple.com/a')).toBeNull();
  });

  it('retourne null pour un type de contenu non-HTML', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        fakeResponse({ contentType: 'application/pdf', body: '%PDF' }),
      );
    expect(await fetcher.fetch('https://exemple.com/a.pdf')).toBeNull();
  });

  it('retourne null si la taille déclarée dépasse la limite', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      fakeResponse({
        contentType: 'text/html',
        contentLength: '9999999999',
        body: 'x',
      }),
    );
    expect(
      await fetcher.fetch('https://exemple.com/a', { maxBytes: 1000 }),
    ).toBeNull();
  });

  it('retourne null sur erreur réseau / timeout', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'));
    expect(await fetcher.fetch('https://exemple.com/a')).toBeNull();
  });
});
