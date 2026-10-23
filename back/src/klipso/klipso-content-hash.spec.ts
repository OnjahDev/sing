import { computeKlipsoContentHash } from './klipso-content-hash';

describe('computeKlipsoContentHash', () => {
  it('est stable pour le même contenu trié', () => {
    const a = computeKlipsoContentHash({
      products: [
        { productId: 'b', quantity: 1 },
        { productId: 'a', quantity: 2 },
      ],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    const b = computeKlipsoContentHash({
      products: [
        { productId: 'a', quantity: 2 },
        { productId: 'b', quantity: 1 },
      ],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    expect(a).toBe(b);
  });

  it('change quand un produit est ajouté', () => {
    const before = computeKlipsoContentHash({
      products: [{ productId: 'a', quantity: 1 }],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    const after = computeKlipsoContentHash({
      products: [
        { productId: 'a', quantity: 1 },
        { productId: 'b', quantity: 1 },
      ],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    expect(before).not.toBe(after);
  });

  it('change quand la quantité d’un produit change', () => {
    const before = computeKlipsoContentHash({
      products: [{ productId: 'a', quantity: 1 }],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    const after = computeKlipsoContentHash({
      products: [{ productId: 'a', quantity: 5 }],
      idDossierExp: 'dos',
      idSocieteFact: 'soc',
      idIndividu: 'ind',
    });
    expect(before).not.toBe(after);
  });
});
