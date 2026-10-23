import { toRegistrableDomain } from './sector-source-domain.util';

describe('toRegistrableDomain', () => {
  it('strips path, scheme and www to the registrable domain', () => {
    expect(toRegistrableDomain('https://www.acuite.fr/article/123')).toBe(
      'acuite.fr',
    );
    expect(toRegistrableDomain('http://acuite.fr')).toBe('acuite.fr');
  });

  it('collapses subdomains to eTLD+1', () => {
    expect(toRegistrableDomain('https://news.acuite.fr/x')).toBe('acuite.fr');
    expect(toRegistrableDomain('https://a.b.c.example.com')).toBe(
      'example.com',
    );
  });

  it('keeps multi-label public suffixes intact', () => {
    expect(toRegistrableDomain('https://shop.foo.co.uk/x')).toBe('foo.co.uk');
    expect(toRegistrableDomain('https://www.bar.com.au')).toBe('bar.com.au');
  });

  it('accepts bare hostnames without scheme', () => {
    expect(toRegistrableDomain('acuite.fr')).toBe('acuite.fr');
    expect(toRegistrableDomain('www.eyewire.news')).toBe('eyewire.news');
  });

  it('lowercases the host', () => {
    expect(toRegistrableDomain('https://WWW.Acuite.FR/x')).toBe('acuite.fr');
  });

  it('returns null for empty or unparseable input', () => {
    expect(toRegistrableDomain(null)).toBeNull();
    expect(toRegistrableDomain(undefined)).toBeNull();
    expect(toRegistrableDomain('')).toBeNull();
    expect(toRegistrableDomain('not a url')).toBeNull();
  });
});
