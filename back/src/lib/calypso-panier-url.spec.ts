import {
  buildCalypsoPanierUrl,
  calypsoPanierUrlFromSessionBase,
} from './calypso-panier-url';

describe('calypso-panier-url', () => {
  const commerciauxBase =
    'https://a2601.atlas.calypso-event.net/cmxpsilmo/SILMO26/commerciaux/dossiers.htm';
  const drcBase =
    'https://a2601.atlas.calypso-event.net/CmxpSilmoTest/TSPPS/drc/dossiers.htm';
  const dossierId = 'ef5fb843-09b6-f011-a8d8-005056ace99d';

  it('ouvre l’onglet Devis du dossier (V3EVT_DossierExp)', () => {
    expect(buildCalypsoPanierUrl(commerciauxBase, dossierId)).toBe(
      `https://a2601.atlas.calypso-event.net/cmxpsilmo/SILMO26/commerciaux/dossiers/devis.htm?V3EVT_DossierExp=${encodeURIComponent(dossierId)}`,
    );
    expect(buildCalypsoPanierUrl(drcBase, dossierId)).toBe(
      `https://a2601.atlas.calypso-event.net/CmxpSilmoTest/TSPPS/drc/dossiers/devis.htm?V3EVT_DossierExp=${encodeURIComponent(dossierId)}`,
    );
  });

  it('ne double pas dossiers/devis.htm si la base est déjà l’onglet Devis', () => {
    const alreadyDevis = `${drcBase.replace(/dossiers\.htm$/i, 'dossiers/devis.htm')}`;
    expect(buildCalypsoPanierUrl(alreadyDevis, dossierId)).toBe(
      `${alreadyDevis}?V3EVT_DossierExp=${encodeURIComponent(dossierId)}`,
    );
  });

  it('retourne null pour une simulation ou des identifiants manquants', () => {
    expect(
      calypsoPanierUrlFromSessionBase(drcBase, dossierId, true),
    ).toBeNull();
    expect(calypsoPanierUrlFromSessionBase(null, dossierId)).toBeNull();
    expect(calypsoPanierUrlFromSessionBase(drcBase, null)).toBeNull();
  });

  it('construit l’URL quand base et dossier sont présents', () => {
    expect(calypsoPanierUrlFromSessionBase(drcBase, dossierId)).toBe(
      buildCalypsoPanierUrl(drcBase, dossierId),
    );
  });
});
