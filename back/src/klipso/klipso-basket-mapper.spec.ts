import {
  buildBasketValorizeBody,
  buildEntitySaveDevisBody,
  buildPanierLigneSaveBody,
  readCreatedPanierLigneIds,
  sumLineAmounts,
  toLineSnapshots,
} from './klipso-basket-mapper';
import type { BasketMapperLineInput } from './klipso-basket-mapper';

function line(
  overrides: Partial<BasketMapperLineInput> &
    Pick<BasketMapperLineInput, 'productId' | 'klipsoProduitId'>,
): BasketMapperLineInput {
  return {
    code: 'SKU1',
    nameFr: 'Produit',
    nameEn: 'Product',
    basePrice: '100',
    currency: 'EUR',
    quantity: 1,
    ...overrides,
  };
}

describe('klipso-basket-mapper', () => {
  it('envoie le GUID Klipso dans IdProduit, pas l’id VAS scopé', () => {
    const { body, lineIds } = buildBasketValorizeBody({
      idIndividu: 'ind-1',
      idSocieteFact: 'soc-1',
      idDossierExp: 'dos-1',
      devFact: 'EUR',
      savePanier: false,
      lines: [
        line({
          productId: 'retromobile-2027:A1B2-GUID',
          klipsoProduitId: 'A1B2-GUID',
        }),
      ],
    });

    expect(lineIds).toHaveLength(1);
    expect(body.options.savePanier).toBe(false);
    expect(body.options.returnCommande).toBe(true);
    expect(body.Panier[0].Etat).toBe('EnCours');
    expect(body.Panier[0]).toMatchObject({
      IdIndividu: 'ind-1',
      IdSocieteFact: 'soc-1',
      TiersFacture: 'Societe',
      DevFact: 'EUR',
      Lignes: [
        {
          Id: lineIds[0],
          IdProduit: 'A1B2-GUID',
          Qte1: 1,
          IdDossierExp: 'dos-1',
        },
      ],
    });
  });

  it('envoie le GUID brut tel quel pour un produit legacy (id = GUID)', () => {
    const { body } = buildBasketValorizeBody({
      idIndividu: 'ind-1',
      idSocieteFact: 'soc-1',
      idDossierExp: 'dos-1',
      devFact: 'EUR',
      savePanier: false,
      lines: [
        line({
          productId: 'legacy-guid',
          klipsoProduitId: 'legacy-guid',
        }),
      ],
    });

    expect(body.Panier[0].Lignes[0].IdProduit).toBe('legacy-guid');
  });

  it('reporte la quantité de la ligne dans Qte1 (bornée à un entier >= 1)', () => {
    const { body } = buildBasketValorizeBody({
      idIndividu: 'ind-1',
      idSocieteFact: 'soc-1',
      idDossierExp: 'dos-1',
      devFact: 'EUR',
      savePanier: false,
      lines: [
        line({ productId: 'prod-1', klipsoProduitId: 'guid-1', quantity: 15 }),
      ],
    });

    expect(body.Panier[0].Lignes[0].Qte1).toBe(15);
  });

  it('construit Entity/Save pour passer en Devis', () => {
    expect(buildEntitySaveDevisBody('panier-1')).toEqual({
      Panier: [{ _ActionFlag: 'update', Id: 'panier-1', Etat: 'Devis' }],
    });
  });

  it('additionne les montants des lignes en tenant compte de la quantité', () => {
    expect(
      sumLineAmounts([
        line({
          productId: 'a',
          klipsoProduitId: 'guid-a',
          code: 'A',
          nameFr: 'A',
          nameEn: 'A',
          basePrice: '10.5',
          quantity: 2,
        }),
        line({
          productId: 'b',
          klipsoProduitId: 'guid-b',
          code: 'B',
          nameFr: 'B',
          nameEn: 'B',
          basePrice: '2',
          quantity: 3,
        }),
      ]),
    ).toBe(27);
  });

  it('corrèle les snapshots Gaia via le GUID, pas via l’id VAS', () => {
    const snapshots = toLineSnapshots(
      [
        line({
          productId: 'retromobile-2027:A1B2-GUID',
          klipsoProduitId: 'A1B2-GUID',
        }),
      ],
      [{ Id: 'gaia-line-1', IdProduit: 'A1B2-GUID' }],
      ['requested-id'],
    );

    expect(snapshots[0]).toMatchObject({
      productId: 'retromobile-2027:A1B2-GUID',
      gaiaLigneId: 'gaia-line-1',
    });
  });
});

/**
 * Contrat mesuré sur `cmxpsilmotest` le 17/09/2026, en l'absence de documentation.
 *
 * Gaia refuse `_ActionFlag: "insert"` (« Bad format »), n'accepte que `create`, et
 * exige alors deux codifications que le mapper n'envoyait pas. Leurs valeurs viennent
 * du datalake, pas d'une supposition : `klipso.panier_ligne.TarifType` ne prend
 * qu'une valeur sur 2 559 697 lignes, et `ModSaisie` en prend trois dont `UneQte`
 * pour une quantité unique, la seule que nos lignes portent.
 */
describe('buildPanierLigneSaveBody — contrat de création Gaia', () => {
  it('crée avec `create`, jamais `insert`, et pose les deux codifications obligatoires', () => {
    const body = buildPanierLigneSaveBody([
      {
        action: 'create',
        id: 'fake-id-1',
        idPanier: 'panier-1',
        idProduit: 'guid-produit',
        idDossierExp: 'dossier-1',
        qte1: 2,
      },
    ]);

    expect(body.PanierLigne[0]).toMatchObject({
      _ActionFlag: 'create',
      Id: 'fake-id-1',
      TarifType: 'HorsTaxe',
      ModSaisie: 'UneQte',
      Qte1: 2,
    });
  });

  it('n’alourdit pas les mises à jour et les suppressions de ces codifications', () => {
    const body = buildPanierLigneSaveBody([
      { action: 'update', id: 'ligne-1', qte1: 3 },
      { action: 'delete', id: 'ligne-2' },
    ]);

    expect(body.PanierLigne[0]).not.toHaveProperty('TarifType');
    expect(body.PanierLigne[0]).not.toHaveProperty('ModSaisie');
    expect(body.PanierLigne[1]).toEqual({
      _ActionFlag: 'delete',
      Id: 'ligne-2',
    });
  });
});

describe('readCreatedPanierLigneIds', () => {
  // Gaia traite l'`Id` envoyé comme une clé de corrélation `_FakeId` et assigne le
  // sien. Le relire est la seule façon de pouvoir remettre la main sur la ligne.
  it('associe le `_FakeId` envoyé à l’identifiant assigné par Gaia', () => {
    const map = readCreatedPanierLigneIds([
      { _Entity: 'Panier', _State: 'Updated', Id: 'panier-1' },
      {
        _Entity: 'PanierLigne',
        _State: 'Created',
        _FakeId: 'fake-id-1',
        Id: 'ligne-assignee',
      },
    ]);

    expect(map.get('fake-id-1')).toBe('ligne-assignee');
    expect(map.size).toBe(1);
  });

  it('ignore une réponse vide, non tableau, ou sans création', () => {
    expect(readCreatedPanierLigneIds(undefined).size).toBe(0);
    expect(readCreatedPanierLigneIds({ isValid: true }).size).toBe(0);
    expect(
      readCreatedPanierLigneIds([
        { _Entity: 'PanierLigne', _State: 'Updated', Id: 'ligne-1' },
      ]).size,
    ).toBe(0);
  });
});
