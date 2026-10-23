import {
  activityDomainLabelFromTaxonomy,
  countryDisplayName,
  exhibitorFidelityLabel,
  productDisplayName,
} from './exhibitor-taxonomy-labels';
import type { SessionTaxonomy } from './exhibitor-taxonomy';

const mockTaxonomy: SessionTaxonomy = {
  sessionId: 'silmo-paris-2026',
  implantation: { '(blank)': null },
  activityCategory: { '(blank)': null },
  activityDomain: {
    '(blank)': null,
    Lunettes: {
      code: 'LUNETTES',
      fr: 'Lunettes',
      en: 'Frames eyeglasses',
    },
  },
};

describe('exhibitor-taxonomy-labels', () => {
  it('exhibitorFidelityLabel : code → libellé FR', () => {
    expect(exhibitorFidelityLabel('ULTRA_LOYAL', 'fr-FR')).toBe('Ultra fidèle');
    expect(exhibitorFidelityLabel('CHURNED', 'fr-FR')).toBe('Abandonniste');
  });

  it('exhibitorFidelityLabel : code → libellé EN', () => {
    expect(exhibitorFidelityLabel('ULTRA_LOYAL', 'en-GB')).toBe('Ultra loyal');
  });

  it('activityDomainLabelFromTaxonomy : LUNETTES → Lunettes', () => {
    expect(
      activityDomainLabelFromTaxonomy(mockTaxonomy, 'LUNETTES', 'fr-FR'),
    ).toBe('Lunettes');
    expect(
      activityDomainLabelFromTaxonomy(mockTaxonomy, 'LUNETTES', 'en-GB'),
    ).toBe('Frames eyeglasses');
  });

  it('activityDomainLabelFromTaxonomy : null → chaîne vide', () => {
    expect(activityDomainLabelFromTaxonomy(mockTaxonomy, null, 'fr-FR')).toBe(
      '',
    );
  });

  it('countryDisplayName : FR → France / France', () => {
    expect(countryDisplayName('FR', 'fr-FR')).toBe('France');
    expect(countryDisplayName('FR', 'en-GB')).toBe('France');
  });

  it('productDisplayName : locale EN priorise nameEn', () => {
    expect(
      productDisplayName(
        { nameFr: 'Bannière web', nameEn: 'Web banner' },
        'en-GB',
      ),
    ).toBe('Web banner');
  });

  it('productDisplayName : fallback nameFr si nameEn vide', () => {
    expect(
      productDisplayName({ nameFr: 'Bannière web', nameEn: '' }, 'en-GB'),
    ).toBe('Bannière web');
  });
});
