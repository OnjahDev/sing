import { DEFAULT_DEV_FACT, resolveDevFact } from './klipso-devise';

describe('resolveDevFact', () => {
  it('reprend la devise de l’évènement (USD pour Vinexpo Americas)', () => {
    expect(resolveDevFact('USD')).toBe('USD');
  });

  it('replie sur EUR quand l’évènement ne déclare pas de DevisesFact', () => {
    expect(resolveDevFact(null)).toBe(DEFAULT_DEV_FACT);
    expect(resolveDevFact(undefined)).toBe(DEFAULT_DEV_FACT);
    expect(resolveDevFact('   ')).toBe(DEFAULT_DEV_FACT);
  });
});
