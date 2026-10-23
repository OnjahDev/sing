import {
  formatOutputLanguageForPrompt,
  localeFromHttpRequest,
  resolveCallBriefLocale,
  resolveOutputLocale,
} from './output-locale';

describe('output-locale', () => {
  it('resolveOutputLocale : en → en-GB', () => {
    expect(resolveOutputLocale('en-US')).toBe('en-GB');
    expect(resolveOutputLocale('en-GB')).toBe('en-GB');
  });

  it('resolveOutputLocale : défaut fr-FR', () => {
    expect(resolveOutputLocale()).toBe('fr-FR');
    expect(resolveOutputLocale('fr-FR')).toBe('fr-FR');
  });

  it('formatOutputLanguageForPrompt', () => {
    expect(formatOutputLanguageForPrompt('en')).toBe('anglais (en-GB)');
    expect(formatOutputLanguageForPrompt('fr-FR')).toBe('français (fr-FR)');
  });

  it('resolveCallBriefLocale : FR → fr-FR', () => {
    expect(
      resolveCallBriefLocale({ country: 'FR', affiliatedCountry: null }),
    ).toBe('fr-FR');
    expect(
      resolveCallBriefLocale({ country: 'de', affiliatedCountry: ' fr ' }),
    ).toBe('fr-FR');
  });

  it('resolveCallBriefLocale : hors FR ou vide → en-GB', () => {
    expect(
      resolveCallBriefLocale({ country: 'DE', affiliatedCountry: null }),
    ).toBe('en-GB');
    expect(
      resolveCallBriefLocale({ country: null, affiliatedCountry: null }),
    ).toBe('en-GB');
    expect(
      resolveCallBriefLocale({ country: 'FR', affiliatedCountry: 'US' }),
    ).toBe('en-GB');
  });

  it('localeFromHttpRequest lit Accept-Language', () => {
    expect(
      localeFromHttpRequest({
        headers: { 'accept-language': 'en-US,en;q=0.9' },
      }),
    ).toBe('en-US,en;q=0.9');
    expect(localeFromHttpRequest({ headers: {} })).toBeUndefined();
  });
});
