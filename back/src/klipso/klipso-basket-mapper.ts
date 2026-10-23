import { randomUUID } from 'node:crypto';
import type { KlipsoBasketExportLineSnapshot } from './klipso.types';

export type BasketValorizeInput = {
  options: {
    savePanier: boolean;
    returnCommande: boolean;
  };
  Panier: Array<{
    IdIndividu: string;
    Etat: string;
    TiersFacture: string;
    IdSocieteFact: string;
    DevFact: string;
    Lignes: Array<{
      Id: string;
      IdProduit: string;
      Qte1: number;
      IdDossierExp: string;
    }>;
  }>;
};

export type BasketMapperLineInput = {
  /** Identifiant VAS interne (`Product.id`, éventuellement scopé session). */
  productId: string;
  /** GUID Klipso envoyé à Gaia (`Product.klipsoProduitId`). */
  klipsoProduitId: string;
  code: string;
  nameFr: string;
  nameEn: string;
  basePrice: string;
  currency: string;
  quantity: number;
};

/** Borne une quantité de ligne à un entier >= 1 (aligné sur le panier). */
function normalizeLineQuantity(quantity: number | undefined): number {
  if (!Number.isFinite(quantity)) {
    return 1;
  }
  return Math.max(1, Math.floor(quantity as number));
}

export function buildBasketValorizeBody(params: {
  idIndividu: string;
  idSocieteFact: string;
  idDossierExp: string;
  devFact: string;
  savePanier: boolean;
  lines: BasketMapperLineInput[];
}): { body: BasketValorizeInput; lineIds: string[] } {
  const lineIds = params.lines.map(() => randomUUID());
  return {
    lineIds,
    body: {
      options: {
        savePanier: params.savePanier,
        returnCommande: true,
      },
      Panier: [
        {
          IdIndividu: params.idIndividu,
          Etat: 'EnCours',
          TiersFacture: 'Societe',
          IdSocieteFact: params.idSocieteFact,
          DevFact: params.devFact,
          Lignes: params.lines.map((line, index) => ({
            Id: lineIds[index],
            IdProduit: line.klipsoProduitId,
            Qte1: normalizeLineQuantity(line.quantity),
            IdDossierExp: params.idDossierExp,
          })),
        },
      ],
    },
  };
}

export function buildEntitySaveDevisBody(panierId: string): {
  Panier: Array<{ _ActionFlag: string; Id: string; Etat: string }>;
} {
  return {
    Panier: [
      {
        _ActionFlag: 'update',
        Id: panierId,
        Etat: 'Devis',
      },
    ],
  };
}

/**
 * Type de tarif d'une ligne de panier. Codification Gaia, pas du texte libre.
 *
 * Mesuré dans le datalake le 17/09/2026 : `klipso.panier_ligne.TarifType` ne prend
 * qu'**une seule** valeur sur ses 2 559 697 lignes, `HorsTaxe`. Même chose sur
 * `klipso.produit.TarifType` (259 343 lignes). Gaia refuse la création d'une ligne
 * sans elle (`PropertyIsMandatory`).
 */
const TARIF_TYPE = 'HorsTaxe';

/**
 * Mode de saisie de la quantité. Codification Gaia : `UneQte`, `DeuxQte` ou `Taux`.
 * Nos lignes ne portent qu'un `Qte1`, donc `UneQte`. Obligatoire à la création.
 */
const MOD_SAISIE = 'UneQte';

export function buildPanierLigneSaveBody(
  lines: Array<{
    action: 'create' | 'update' | 'delete';
    id?: string;
    idPanier?: string;
    idProduit?: string;
    idDossierExp?: string;
    qte1?: number;
  }>,
): { PanierLigne: Array<Record<string, unknown>> } {
  return {
    PanierLigne: lines.map((line) => {
      const payload: Record<string, unknown> = {
        _ActionFlag: line.action,
      };
      if (line.id) payload.Id = line.id;
      if (line.idPanier) payload.IdPanier = line.idPanier;
      if (line.idProduit) payload.IdProduit = line.idProduit;
      if (line.idDossierExp) payload.IdDossierExp = line.idDossierExp;
      if (line.qte1 != null) payload.Qte1 = line.qte1;
      if (line.action === 'create') {
        payload.TarifType = TARIF_TYPE;
        payload.ModSaisie = MOD_SAISIE;
      }
      return payload;
    }),
  };
}

/**
 * Corrélation `_FakeId` → `Id` renvoyée par `Entity/Save` sur une création.
 *
 * Gaia n'utilise pas l'`Id` qu'on lui envoie : il le traite comme une clé de
 * corrélation (`_FakeId`) et assigne le sien. Sans cette lecture, on mémorise un
 * identifiant qui n'existe pas chez lui, et la mise à jour suivante échoue en
 * `EntityNotExist`. Même principe que `SetPanierLignePanier` sur `Basket/Valorize`.
 */
export function readCreatedPanierLigneIds(
  response: unknown,
): Map<string, string> {
  const created = new Map<string, string>();
  const rows = Array.isArray(response)
    ? response
    : ((response as { data?: unknown })?.data ?? []);
  if (!Array.isArray(rows)) {
    return created;
  }
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const entry = row as {
      _Entity?: unknown;
      _State?: unknown;
      _FakeId?: unknown;
      Id?: unknown;
    };
    if (
      entry._Entity === 'PanierLigne' &&
      entry._State === 'Created' &&
      typeof entry._FakeId === 'string' &&
      typeof entry.Id === 'string'
    ) {
      created.set(entry._FakeId, entry.Id);
    }
  }
  return created;
}

export function toLineSnapshots(
  lines: BasketMapperLineInput[],
  gaiaLines: Array<{ Id?: string; IdProduit?: string }> | undefined,
  requestedLineIds: string[],
): KlipsoBasketExportLineSnapshot[] {
  const byProduct = new Map<string, string>();
  for (const gaiaLine of gaiaLines ?? []) {
    if (gaiaLine.IdProduit && gaiaLine.Id) {
      byProduct.set(gaiaLine.IdProduit, gaiaLine.Id);
    }
  }
  return lines.map((line, index) => ({
    productId: line.productId,
    gaiaLigneId:
      byProduct.get(line.klipsoProduitId) ?? requestedLineIds[index] ?? null,
    code: line.code,
    nameFr: line.nameFr,
    nameEn: line.nameEn,
    basePrice: line.basePrice,
    currency: line.currency,
    quantity: normalizeLineQuantity(line.quantity),
  }));
}

export function sumLineAmounts(lines: BasketMapperLineInput[]): number {
  return lines.reduce((sum, line) => {
    const n = Number.parseFloat(line.basePrice);
    return (
      sum + (Number.isFinite(n) ? n : 0) * normalizeLineQuantity(line.quantity)
    );
  }, 0);
}
