import { parseKlipsoBasketExportStrategy } from './klipso-export-strategy';

describe('parseKlipsoBasketExportStrategy', () => {
  it('mappe les valeurs GraphQL', () => {
    expect(parseKlipsoBasketExportStrategy('RECREATE')).toBe('recreate');
    expect(parseKlipsoBasketExportStrategy('UPDATE')).toBe('update');
  });

  it('retourne undefined si absent ou inconnu', () => {
    expect(parseKlipsoBasketExportStrategy(undefined)).toBeUndefined();
    expect(parseKlipsoBasketExportStrategy(null)).toBeUndefined();
    expect(parseKlipsoBasketExportStrategy('OTHER')).toBeUndefined();
  });
});
