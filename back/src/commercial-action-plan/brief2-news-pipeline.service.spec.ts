import { Brief2NewsPipelineService } from './brief2-news-pipeline.service';
import { buildNoSignalsBrief2 } from './brief2-write-prompt.builder';
import type { LlmService } from '../llm/llm.service';
import type { NewsVerificationService } from './news-verification/news-verification.service';
import type { VerifiedArticle } from './news-verification/news-verification.service';
import type { NewsSearchResult } from './news-verification/news-search-provider';
import type { ArticleRelevanceClassifier } from './article-relevance.classifier';

const NOW = new Date('2026-06-12T12:00:00.000Z');

function verified(url: string, iso: string): VerifiedArticle {
  return {
    url,
    finalUrl: url,
    publishedIso: iso,
    dateSource: 'json-ld',
    title: 'Titre',
    excerpt: 'Extrait factuel.',
  };
}

function searchResult(url: string): NewsSearchResult {
  return { url, title: null, publishedDate: null, snippet: null };
}

type Setup = {
  searchResults: NewsSearchResult[];
  verifyResult: VerifiedArticle[];
  /** Sous-ensemble retourné par le classifieur (défaut : pass-through). */
  relevantResult?: VerifiedArticle[];
  writtenBrief2?: string;
};

function makePipeline(setup: Setup) {
  const llm = {
    generate: jest.fn().mockResolvedValue({
      schemaVersion: 1,
      locale: 'fr-FR',
      brief2: setup.writtenBrief2 ?? 'BRIEF FINAL',
    }),
  };
  const verification = {
    verify: jest.fn().mockResolvedValue(setup.verifyResult),
  };
  const relevance = {
    filter: jest
      .fn()
      .mockImplementation((_name: string, articles: VerifiedArticle[]) =>
        Promise.resolve(setup.relevantResult ?? articles),
      ),
  };
  const search = {
    search: jest.fn().mockResolvedValue(setup.searchResults),
  };
  const service = new Brief2NewsPipelineService(
    llm as unknown as LlmService,
    verification as unknown as NewsVerificationService,
    relevance as unknown as ArticleRelevanceClassifier,
    search,
  );
  return { service, llm, verification, relevance, search };
}

const baseParams = {
  systemPrompt: 'SYS',
  // Renvoie les consignes éditoriales avec le bloc d'articles déjà inséré.
  renderWritePrompt: (articlesBlock: string) =>
    Promise.resolve(`CONSIGNES\n\n${articlesBlock}`),
  locale: 'fr-FR',
  exhibitorName: 'HOYA',
  referenceNow: NOW,
};

describe('Brief2NewsPipelineService', () => {
  it('cherche → vérifie → classe → rédige', async () => {
    const searchResults = [searchResult('https://a.fr/x')];
    const { service, llm, verification, relevance, search } = makePipeline({
      searchResults,
      verifyResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
      writtenBrief2: 'BRIEF FINAL',
    });

    const result = await service.generate(baseParams);

    expect(search.search).toHaveBeenCalledWith(
      'HOYA',
      expect.objectContaining({ maxAgeDays: 365 }),
    );
    expect(verification.verify).toHaveBeenCalledWith(
      searchResults,
      expect.objectContaining({ exhibitorName: 'HOYA', maxAgeDays: 365 }),
    );
    expect(relevance.filter).toHaveBeenCalledWith(
      'HOYA',
      expect.any(Array),
      expect.objectContaining({ modelTier: 'MEDIUM' }),
    );
    // Phase 2 : rédaction LLM avec le palier propre au Brief 2.
    expect(llm.generate).toHaveBeenCalledTimes(1);
    expect(llm.generate).toHaveBeenCalledWith(
      expect.objectContaining({ modelTier: 'MEDIUM', webSearch: false }),
    );
    expect(result.brief2).toBe('BRIEF FINAL');
    expect(result.verifiedCount).toBe(1);
  });

  it('transmet le secteur du salon au classifieur de pertinence', async () => {
    const { service, relevance } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
    });

    await service.generate({
      ...baseParams,
      sector: 'moto',
    });

    expect(relevance.filter).toHaveBeenCalledWith(
      'HOYA',
      expect.any(Array),
      expect.objectContaining({
        sector: 'moto',
      }),
    );
  });

  it('transmet les mots-clés négatifs globaux à la vérification', async () => {
    const { service, verification } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
    });

    await service.generate(baseParams);

    expect(verification.verify).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({
        negativeKeywords: expect.arrayContaining(['procès']),
      }),
    );
  });

  it('ajoute une requête ciblée sur le site officiel quand il est fourni', async () => {
    const { service, search } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
    });

    await service.generate({
      ...baseParams,
      officialSiteUrl: 'https://www.hoyavision.com',
      // Salon avec presse pro (passe #4). Les mots-clés de la passe #2 sont globaux (JSON).
      searchDomains: ['acuite.fr'],
    });

    // 2 passes news (nom + signaux) + general + general/presse-pro + site officiel.
    expect(search.search).toHaveBeenCalledTimes(5);
    expect(search.search).toHaveBeenCalledWith(
      'HOYA',
      expect.objectContaining({
        includeDomains: ['hoyavision.com'],
        topic: 'general',
      }),
    );
  });

  it('écarte les articles jugés non pertinents par le classifieur', async () => {
    const { service } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [
        verified('https://a.fr/x', '2026-05-01T00:00:00.000Z'),
        verified('https://a.fr/peripherique', '2026-05-02T00:00:00.000Z'),
      ],
      relevantResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
    });

    const result = await service.generate(baseParams);
    expect(result.verifiedCount).toBe(1);
  });

  it('repli si la vérification ne garde rien (et ne classe pas)', async () => {
    const { service, llm, relevance } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [],
    });

    const result = await service.generate(baseParams);

    expect(result.brief2).toBe(buildNoSignalsBrief2('fr-FR'));
    expect(result.verifiedCount).toBe(0);
    expect(relevance.filter).not.toHaveBeenCalled();
    expect(llm.generate).not.toHaveBeenCalled();
  });

  it('repli si le classifieur ne garde aucun article', async () => {
    const { service, llm } = makePipeline({
      searchResults: [searchResult('https://a.fr/x')],
      verifyResult: [verified('https://a.fr/x', '2026-05-01T00:00:00.000Z')],
      relevantResult: [],
    });

    const result = await service.generate(baseParams);

    expect(result.brief2).toBe(buildNoSignalsBrief2('fr-FR'));
    expect(result.verifiedCount).toBe(0);
    expect(llm.generate).not.toHaveBeenCalled();
  });

  it('limite le nombre d’articles à maxArticles', async () => {
    const { service } = makePipeline({
      searchResults: [searchResult('https://a.fr/1')],
      verifyResult: [
        verified('https://a.fr/1', '2026-05-05T00:00:00.000Z'),
        verified('https://a.fr/2', '2026-05-04T00:00:00.000Z'),
        verified('https://a.fr/3', '2026-05-03T00:00:00.000Z'),
        verified('https://a.fr/4', '2026-05-02T00:00:00.000Z'),
        verified('https://a.fr/5', '2026-05-01T00:00:00.000Z'),
      ],
    });

    const result = await service.generate(baseParams);
    expect(result.verifiedCount).toBe(3);
  });
});
