import { ArticleRelevanceClassifier } from './article-relevance.classifier';
import type { LlmService } from '../llm/llm.service';
import type { VerifiedArticle } from './news-verification/news-verification.service';

function article(
  url: string,
  iso = '2026-05-01T00:00:00.000Z',
): VerifiedArticle {
  return {
    url,
    finalUrl: url,
    publishedIso: iso,
    dateSource: 'json-ld',
    title: 'Titre',
    excerpt: 'Extrait.',
  };
}

type Verdict = {
  id: number;
  isAboutExhibitor: boolean;
  isActionable: boolean;
  category: string | null;
  storyKey: string | null;
  confidence: number;
};

function relevant(id: number, storyKey: string): Verdict {
  return {
    id,
    isAboutExhibitor: true,
    isActionable: true,
    category: 'nouveau_produit',
    storyKey,
    confidence: 0.9,
  };
}

function makeClassifier(verdicts: Verdict[]) {
  const llm = {
    generate: jest.fn().mockResolvedValue({ verdicts }),
  };
  const classifier = new ArticleRelevanceClassifier(
    llm as unknown as LlmService,
  );
  return { classifier, llm };
}

describe('ArticleRelevanceClassifier', () => {
  it('garde un article jugé pertinent et actionnable', async () => {
    const { classifier } = makeClassifier([relevant(1, 'lancement-x')]);

    const kept = await classifier.filter('HOYA', [
      article('https://a.fr/hoya'),
    ]);
    expect(kept.map((a) => a.url)).toEqual(['https://a.fr/hoya']);
  });

  it('écarte un article qui ne parle pas principalement de l’exposant', async () => {
    const { classifier } = makeClassifier([
      { ...relevant(1, 'world-sight-day'), isAboutExhibitor: false },
    ]);

    const kept = await classifier.filter('HOYA', [
      article('https://a.fr/newswav'),
    ]);
    expect(kept).toHaveLength(0);
  });

  it('écarte un article non actionnable ou peu confiant', async () => {
    const { classifier } = makeClassifier([
      { ...relevant(1, 's1'), isActionable: false },
      { ...relevant(2, 's2'), confidence: 0.2 },
    ]);

    const kept = await classifier.filter('HOYA', [
      article('https://a.fr/inst'),
      article('https://a.fr/lowconf'),
    ]);
    expect(kept).toHaveLength(0);
  });

  it('déduplique deux articles décrivant le même fait (même storyKey)', async () => {
    const { classifier } = makeClassifier([
      relevant(1, 'rachat-spy-serengeti'),
      relevant(2, 'rachat-spy-serengeti'),
    ]);

    const kept = await classifier.filter('Safilo', [
      article('https://a.fr/wwd', '2026-05-13T00:00:00.000Z'),
      article('https://a.fr/fashionunited', '2026-04-21T00:00:00.000Z'),
    ]);

    // Une seule actu par fait : on garde la plus récente (1ʳᵉ dans l'ordre reçu).
    expect(kept.map((a) => a.url)).toEqual(['https://a.fr/wwd']);
  });

  it('garde des storyKey distincts', async () => {
    const { classifier } = makeClassifier([
      relevant(1, 'rachat-x'),
      relevant(2, 'resultats-t1'),
    ]);

    const kept = await classifier.filter('Safilo', [
      article('https://a.fr/1'),
      article('https://a.fr/2'),
    ]);
    expect(kept).toHaveLength(2);
  });

  it('tolère un storyKey null (repli sur l’URL, pas d’échec)', async () => {
    const { classifier } = makeClassifier([
      { ...relevant(1, 'k'), storyKey: null, category: null },
    ]);
    const kept = await classifier.filter('HOYA', [article('https://a.fr/x')]);
    expect(kept.map((a) => a.url)).toEqual(['https://a.fr/x']);
  });

  it('écarte un article non jugé (verdict absent)', async () => {
    const { classifier } = makeClassifier([]); // aucun verdict
    const kept = await classifier.filter('HOYA', [article('https://a.fr/x')]);
    // Plus de « bénéfice du doute » : sans verdict, l'article est écarté.
    expect(kept).toHaveLength(0);
  });

  it('rapproche par index, pas par URL : un verdict hors-sujet écarte bien son article', async () => {
    // Le LLM juge l'article 1 hors-sujet. Même si (en prod) il réécrit l'URL, le
    // rapprochement par index garantit que ce verdict s'applique au bon article.
    const { classifier } = makeClassifier([
      { ...relevant(1, 'autre-sport'), isAboutExhibitor: false },
    ]);
    const kept = await classifier.filter('CLUB OPTICLIBRE', [
      article('https://sports.yahoo.com/articles/beyond-world-cup'),
    ]);
    expect(kept).toHaveLength(0);
  });

  it('injecte le contexte secteur dans le prompt quand fourni', async () => {
    const { classifier, llm } = makeClassifier([relevant(1, 'x')]);

    await classifier.filter('Yamaha', [article('https://a.fr/yamaha')], {
      sector: 'moto',
    });

    const userPrompt = llm.generate.mock.calls[0][0].userPrompt as string;
    expect(userPrompt).toContain('secteur « moto »');
    expect(userPrompt).toContain('isAboutExhibitor: false');
  });

  it("n'ajoute aucun contexte secteur quand sector n'est pas fourni", async () => {
    const { classifier, llm } = makeClassifier([relevant(1, 'x')]);

    await classifier.filter('HOYA', [article('https://a.fr/hoya')]);

    const userPrompt = llm.generate.mock.calls[0][0].userPrompt as string;
    expect(userPrompt).not.toContain('Contexte salon');
  });

  it('ne fait aucun appel LLM si la liste est vide', async () => {
    const { classifier, llm } = makeClassifier([]);
    const kept = await classifier.filter('HOYA', []);
    expect(kept).toEqual([]);
    expect(llm.generate).not.toHaveBeenCalled();
  });

  it('découpe en lots et reprojette les verdicts sur l’index global', async () => {
    // 3 articles, lots de 2 → 2 appels LLM. Chaque appel renumérote les id à 1.
    // Lot 1 = [a, b] : a pertinent, b hors-sujet. Lot 2 = [c] (id=1) : pertinent.
    const llm = {
      generate: jest
        .fn()
        .mockResolvedValueOnce({
          verdicts: [
            relevant(1, 'sa'),
            { ...relevant(2, 'sb'), isAboutExhibitor: false },
          ],
        })
        .mockResolvedValueOnce({ verdicts: [relevant(1, 'sc')] }),
    };
    const classifier = new ArticleRelevanceClassifier(
      llm as unknown as LlmService,
    );

    const kept = await classifier.filter(
      'Safilo',
      [
        article('https://a.fr/a'),
        article('https://a.fr/b'),
        article('https://a.fr/c'),
      ],
      { chunkSize: 2 },
    );

    expect(llm.generate).toHaveBeenCalledTimes(2);
    // b (id 2 du lot 1) écarté ; c (id 1 du lot 2) bien rattaché à l'index global 2.
    expect(kept.map((a) => a.url)).toEqual([
      'https://a.fr/a',
      'https://a.fr/c',
    ]);
  });
});
