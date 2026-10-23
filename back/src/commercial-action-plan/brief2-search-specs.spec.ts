import {
  buildBrief2SearchSpecs,
  OPTICAL_TRADE_PRESS,
} from './brief2-search-specs';

describe('buildBrief2SearchSpecs', () => {
  it('combine des passes news et general', () => {
    const topics = buildBrief2SearchSpecs('Novacel').map((s) => s.topic);
    expect(topics).toContain('news');
    expect(topics).toContain('general');
  });

  it('sans configuration, ni passe presse pro ni requête enrichie', () => {
    // Les mots-clés (passe #2) et la presse pro (passe #4) ne sont câblés qu'en config.
    const specs = buildBrief2SearchSpecs('Novacel');
    expect(specs.some((s) => s.includeDomains)).toBe(false);
    const newsSpecs = specs.filter((s) => s.topic === 'news');
    expect(newsSpecs).toHaveLength(1);
    expect(newsSpecs[0]?.query).toBe('Novacel');
  });

  it('inclut la presse pro et la requête enrichie quand la config les fournit', () => {
    const specs = buildBrief2SearchSpecs('Novacel', undefined, {
      tradePressDomains: OPTICAL_TRADE_PRESS,
      enrichmentKeywords: ['lancement produit', 'acquisition'],
    });
    const pro = specs.find((s) => s.includeDomains?.includes('acuite.fr'));
    expect(pro?.topic).toBe('general');
    expect(pro?.includeDomains).toEqual(OPTICAL_TRADE_PRESS);
    const enriched = specs.find(
      (s) => s.topic === 'news' && s.query !== 'Novacel',
    );
    expect(enriched?.query).toBe('Novacel lancement produit acquisition');
  });

  it('ajoute une passe ciblée sur le site officiel si fourni', () => {
    const site = buildBrief2SearchSpecs(
      'Novacel',
      'https://www.novacel-optical.com/',
    ).find((s) => s.includeDomains?.includes('novacel-optical.com'));
    expect(site?.topic).toBe('general');
  });

  it('sans site officiel, pas de passe site dédiée', () => {
    const specs = buildBrief2SearchSpecs('Novacel');
    expect(
      specs.some((s) => s.includeDomains?.includes('novacel-optical.com')),
    ).toBe(false);
  });

  describe('configuration par salon', () => {
    it('utilise l’allowlist de presse pro fournie par le salon', () => {
      const domains = ['vogue.com', 'wwd.com'];
      const pro = buildBrief2SearchSpecs('Acme', undefined, {
        tradePressDomains: domains,
      }).find((s) => s.includeDomains?.includes('vogue.com'));
      expect(pro?.topic).toBe('general');
      expect(pro?.includeDomains).toEqual(domains);
      // La presse optique par défaut ne doit plus apparaître.
      expect(pro?.includeDomains).not.toContain('acuite.fr');
    });

    it('désactive la passe presse pro quand la liste est vide', () => {
      const specs = buildBrief2SearchSpecs('Acme', undefined, {
        tradePressDomains: [],
      });
      expect(specs.some((s) => s.includeDomains?.includes('acuite.fr'))).toBe(
        false,
      );
    });

    it('enrichit la requête news avec les mots-clés fournis', () => {
      const enriched = buildBrief2SearchSpecs('Acme', undefined, {
        enrichmentKeywords: ['collection', 'flagship opening'],
      }).find((s) => s.topic === 'news' && s.query !== 'Acme');
      expect(enriched?.query).toBe('Acme collection flagship opening');
    });

    it('désactive la requête news enrichie quand les mots-clés sont vides', () => {
      const newsSpecs = buildBrief2SearchSpecs('Acme', undefined, {
        enrichmentKeywords: [],
      }).filter((s) => s.topic === 'news');
      expect(newsSpecs).toHaveLength(1);
      expect(newsSpecs[0]?.query).toBe('Acme');
    });
  });
});
