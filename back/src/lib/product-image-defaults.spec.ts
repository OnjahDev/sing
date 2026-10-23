import { resolveDefaultProductImageStorageKey } from './product-image-defaults';

describe('resolveDefaultProductImageStorageKey', () => {
  it('null pour les produits non-MEDIA (badge, invitation, sponsoring sur-mesure)', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Badge exposant complémentaire',
        type: 'OTHER',
      }),
    ).toBeNull();
  });

  it('bannières e-newsletter (SILMO et Retromobile) → emailing-banner', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Bannière pub e-newsletter exposants',
        type: 'MEDIA',
      }),
    ).toBe('defaults/emailing-banner.jpg');
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Pack 3 bannières pub e-newsletter visiteurs',
        type: 'MEDIA',
      }),
    ).toBe('defaults/emailing-banner.jpg');
  });

  it('logo sur le plan de visite → interactive-plan-logo (priorité sur le générique logo)', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Logo sur le Plan de visite',
        type: 'MEDIA',
      }),
    ).toBe('defaults/interactive-plan-logo.jpg');
  });

  it('raison sociale en gras dans la liste des exposants → exhibitor-sheet-logo', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Raison sociale en gras dans la liste des exposants',
        type: 'MEDIA',
      }),
    ).toBe('defaults/exhibitor-sheet-logo.jpg');
  });

  it('produit MEDIA sans mot-clé connu → repli générique banner', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'Totem digital intérieur',
        type: 'MEDIA',
      }),
    ).toBe('defaults/banner.jpg');
  });

  it('insensible aux accents et à la casse', () => {
    expect(
      resolveDefaultProductImageStorageKey({
        nameFr: 'BANNIÈRE PUB E-NEWSLETTER EXPOSANTS',
        type: 'MEDIA',
      }),
    ).toBe('defaults/emailing-banner.jpg');
  });
});
