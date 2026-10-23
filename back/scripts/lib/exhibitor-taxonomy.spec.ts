import {
  buildExhibitorSearchPlainText,
  countrySearchTerms,
  type SessionTaxonomy,
} from './exhibitor-taxonomy';

function mockTaxonomy(): SessionTaxonomy {
  return {
    sessionId: 'silmo-paris-2026',
    implantation: { '(blank)': null },
    activityCategory: {
      '(blank)': null,
      Lunettes: {
        code: 'LUNETTES',
        fr: 'Lunettes',
        en: 'Frames eyeglasses',
      },
    },
    activityDomain: {
      '(blank)': null,
      Lunettes: {
        code: 'LUNETTES',
        fr: 'Lunettes',
        en: 'Frames eyeglasses',
      },
    },
  };
}

describe('countrySearchTerms', () => {
  it('inclut le code ISO et le nom localisé', () => {
    const terms = countrySearchTerms('DE', null);
    expect(terms).toContain('DE');
    expect(terms.some((t) => t.toLowerCase().includes('allemagne'))).toBe(true);
    expect(terms.some((t) => t.toLowerCase().includes('germany'))).toBe(true);
  });

  it('priorise le pays affilié sans dupliquer le même code', () => {
    const terms = countrySearchTerms('FR', 'FR');
    expect(terms.filter((t) => t === 'FR')).toHaveLength(1);
  });

  it('ignore les codes invalides', () => {
    expect(countrySearchTerms('FRA', null)).toEqual([]);
    expect(countrySearchTerms(null, null)).toEqual([]);
  });
});

describe('buildExhibitorSearchPlainText', () => {
  it('inclut les libellés activité (ex. lunettes)', () => {
    const tax = mockTaxonomy();
    const plain = buildExhibitorSearchPlainText(tax, {
      companyName: 'CHINA OPTOMETRIC & OPTICAL ASSOCIATION',
      salesRepName: 'Bettina LANCEREAU',
      salesRepEmail: null,
      fidelity: 'ULTRA_LOYAL',
      implantationSectors: [],
      activityCategory: 'LUNETTES',
      activityDomain: 'LUNETTES',
      country: 'CN',
      affiliatedCountry: 'CN',
    });
    expect(plain.toLowerCase()).toContain('lunettes');
  });
});
