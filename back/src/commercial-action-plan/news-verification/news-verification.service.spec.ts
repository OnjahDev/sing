import { NewsVerificationService } from './news-verification.service';
import type {
  ArticlePageFetcher,
  FetchedArticlePage,
} from './article-page-fetcher';

const NOW = new Date('2026-06-12T12:00:00.000Z');

function htmlDated(iso: string, extra = ''): string {
  return `<meta property="article:published_time" content="${iso}">${extra}`;
}

/** Fetcher de test : sert un HTML par URL (ou `null` = injoignable). */
class StubFetcher {
  public calls = 0;
  constructor(private readonly pages: Record<string, string | null>) {}

  fetch(url: string): Promise<FetchedArticlePage | null> {
    this.calls += 1;
    const html = this.pages[url];
    if (html == null) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ finalUrl: url, status: 200, html });
  }
}

function makeService(pages: Record<string, string | null>): {
  service: NewsVerificationService;
  stub: StubFetcher;
} {
  const stub = new StubFetcher(pages);
  const service = new NewsVerificationService(
    stub as unknown as ArticlePageFetcher,
  );
  return { service, stub };
}

describe('NewsVerificationService', () => {
  it('garde les articles récents et écarte les trop vieux', async () => {
    const { service } = makeService({
      'https://m.fr/recent': htmlDated('2026-01-10'),
      'https://m.fr/vieux': htmlDated('2024-01-01'),
    });

    const result = await service.verify(
      [{ url: 'https://m.fr/recent' }, { url: 'https://m.fr/vieux' }],
      { referenceNow: NOW },
    );

    expect(result).toHaveLength(1);
    expect(result[0].url).toBe('https://m.fr/recent');
    expect(result[0].dateSource).toBe('meta:article:published_time');
  });

  it('utilise la date du moteur si la page n’expose pas de date', async () => {
    const { service } = makeService({
      'https://m.fr/nodate': '<html><body>contenu sans date</body></html>',
    });

    const result = await service.verify(
      [{ url: 'https://m.fr/nodate', publishedDate: '2026-05-01' }],
      { referenceNow: NOW },
    );

    expect(result).toHaveLength(1);
    expect(result[0].dateSource).toBe('search-provider');
    expect(result[0].publishedIso).toBe('2026-05-01T00:00:00.000Z');
  });

  it('écarte un article sans aucune date vérifiable', async () => {
    const { service } = makeService({
      'https://m.fr/x': '<html>aucune date</html>',
    });
    const result = await service.verify([{ url: 'https://m.fr/x' }], {
      referenceNow: NOW,
    });
    expect(result).toHaveLength(0);
  });

  it('écarte les URLs injoignables (garde-fou HTTP 200)', async () => {
    const { service } = makeService({ 'https://m.fr/ko': null });
    const result = await service.verify([{ url: 'https://m.fr/ko' }], {
      referenceNow: NOW,
    });
    expect(result).toHaveLength(0);
  });

  it('déduplique les variantes trackées avant de fetcher', async () => {
    const { service, stub } = makeService({
      'https://m.fr/a': htmlDated('2026-05-01'),
    });

    const result = await service.verify(
      [
        { url: 'https://m.fr/a?utm_source=nl' },
        { url: 'https://m.fr/a/' },
        { url: 'https://m.fr/a#x' },
      ],
      { referenceNow: NOW },
    );

    expect(result).toHaveLength(1);
    expect(stub.calls).toBe(1);
  });

  it('préfère l’extrait (snippet) fourni par le moteur', async () => {
    const { service } = makeService({
      'https://m.fr/a': htmlDated('2026-05-01', '<p>texte de la page</p>'),
    });

    const result = await service.verify(
      [{ url: 'https://m.fr/a', snippet: 'Extrait Tavily propre.' }],
      { referenceNow: NOW },
    );

    expect(result[0].excerpt).toBe('Extrait Tavily propre.');
  });

  it('exige que l’exposant apparaisse dans l’article (garde-fou pertinence)', async () => {
    const { service } = makeService({
      'https://m.fr/hoya': htmlDated(
        '2026-05-01',
        '<p>HOYA lance un verre.</p>',
      ),
      'https://m.fr/autre': htmlDated(
        '2026-05-01',
        '<p>Bausch + Lomb lenses.</p>',
      ),
    });

    const result = await service.verify(
      [
        { url: 'https://m.fr/hoya', snippet: 'HOYA présente' },
        { url: 'https://m.fr/autre', snippet: 'Bausch + Lomb' },
      ],
      { referenceNow: NOW, exhibitorName: 'HOYA Vision Care' },
    );

    expect(result).toHaveLength(1);
    expect(result[0].url).toBe('https://m.fr/hoya');
  });

  it('écarte les URLs LinkedIn même joignables et bien datées (risque d’homonyme)', async () => {
    const { service, stub } = makeService({
      'https://uk.linkedin.com/company/auto-sportiva-limited': htmlDated(
        '2026-05-01',
        '<p>Auto Sportiva Limited.</p>',
      ),
    });

    const result = await service.verify(
      [
        {
          url: 'https://uk.linkedin.com/company/auto-sportiva-limited',
          snippet: 'Auto Sportiva',
        },
      ],
      { referenceNow: NOW, exhibitorName: 'Auto Sportiva' },
    );

    expect(result).toHaveLength(0);
    expect(stub.calls).toBe(0); // écarté avant tout fetch
  });

  it('écarte un article dont le titre/extrait contient un mot-clé négatif', async () => {
    const { service } = makeService({
      'https://m.fr/proces': htmlDated(
        '2026-05-01',
        '<p>Volkswagen visé par un procès pour dieselgate.</p>',
      ),
      'https://m.fr/ok': htmlDated(
        '2026-05-01',
        '<p>Volkswagen lance un nouveau modèle électrique.</p>',
      ),
    });

    const result = await service.verify(
      [
        { url: 'https://m.fr/proces', snippet: 'Volkswagen visé par un procès' },
        { url: 'https://m.fr/ok', snippet: 'Volkswagen lance un modèle' },
      ],
      {
        referenceNow: NOW,
        exhibitorName: 'Volkswagen',
        negativeKeywords: ['procès', 'scandale'],
      },
    );

    expect(result.map((a) => a.url)).toEqual(['https://m.fr/ok']);
  });

  it('trie les résultats du plus récent au plus ancien', async () => {
    const { service } = makeService({
      'https://m.fr/jan': htmlDated('2026-01-10'),
      'https://m.fr/mai': htmlDated('2026-05-01'),
      'https://m.fr/mar': htmlDated('2026-03-15'),
    });

    const result = await service.verify(
      [
        { url: 'https://m.fr/jan' },
        { url: 'https://m.fr/mai' },
        { url: 'https://m.fr/mar' },
      ],
      { referenceNow: NOW },
    );

    expect(result.map((a) => a.url)).toEqual([
      'https://m.fr/mai',
      'https://m.fr/mar',
      'https://m.fr/jan',
    ]);
  });
});
