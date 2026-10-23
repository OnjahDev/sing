import type { PrismaService } from '../prisma/prisma.service';
import type { KlipsoBasketExportLineSnapshot } from './klipso.types';

/**
 * Lignée d'export à ne pas décompter, et salon concerné.
 *
 * L'export en cours *remplace* le précédent de la même lignée
 * (`sessionId` + `exhibitorId` + `salespersonId`) : en stratégie « mettre à jour » il
 * réécrit les lignes du même panier Gaia, en « recréer » il marque le précédent
 * `supersededByExportId`. Décompter son propre devis précédent refuserait au
 * commercial d'augmenter une quantité qu'il a déjà réservée lui-même.
 */
export type KlipsoPendingExportScope = {
  sessionId: string;
  exhibitorId: string;
  salespersonId: string;
};

function readQuantity(line: KlipsoBasketExportLineSnapshot): number {
  // Snapshots antérieurs à la quantité réelle : une ligne valait un exemplaire.
  const raw = typeof line.quantity === 'number' ? line.quantity : 1;
  return Number.isFinite(raw) ? Math.max(1, Math.floor(raw)) : 1;
}

function isLineSnapshot(
  value: unknown,
): value is KlipsoBasketExportLineSnapshot {
  return (
    typeof value === 'object' &&
    value != null &&
    'productId' in value &&
    typeof value.productId === 'string'
  );
}

/**
 * Date à laquelle `Product.stockDisponible` a été recalculé pour ce salon.
 *
 * `RecoJob.importedAt` est posé en fin de job, *après* l'import catalogue qui écrit
 * `stockDisponible` (cf. `reco-job.service.ts`). C'est donc l'horodatage exact de
 * fraîcheur de ce chiffre, et non `Product.updatedAt` qui bouge aussi sur une
 * simple bascule de visibilité en back-office.
 *
 * `null` = aucun recalcul connu : on ne peut alors rien affirmer sur la fraîcheur du
 * stock, et l'appelant décompte tous les devis actifs (fail-closed).
 */
async function findStockRefreshedAt(
  prisma: PrismaService,
  sessionId: string,
): Promise<Date | null> {
  const job = await prisma.recoJob.findFirst({
    where: { sessionId, importedAt: { not: null } },
    orderBy: { importedAt: 'desc' },
    select: { importedAt: true },
  });
  return job?.importedAt ?? null;
}

/**
 * Quantités déjà engagées chez Klipso par **d'autres** devis du salon, et invisibles
 * du stock catalogue.
 *
 * Le trou que ça ferme : `Product.stockDisponible` vaut `quota − ventes réelles` au
 * dernier run reco, et `klipso.stock.QteDisponible` ne bouge pas puisque Klipso ne
 * réserve pas sur nos salons (mesuré le 17/09, cf. issue #7). Entre deux runs, deux
 * commerciaux peuvent donc pousser chacun le dernier exemplaire d'un produit sous
 * quota sans que rien ne s'y oppose. On rejoue ici la réservation que Klipso ne fait
 * pas, à partir des devis qu'on a nous-mêmes poussés.
 *
 * Périmètre, et ses limites assumées :
 * - **le dernier devis de chaque lignée** (`exhibitorId` + `salespersonId`), un devis
 *   remplacé ne représentant plus d'engagement commercial. On ne se fie **pas** à
 *   `supersededByExportId` : mesuré le 18/09 sur staging, la colonne pointait à
 *   l'envers sur tout l'historique (cf. `persistExport`, corrigé depuis). Repartir du
 *   plus récent par lignée est de toute façon plus robuste, puisque ça ne dépend
 *   d'aucune écriture passée ;
 * - **hors simulations** : elles n'ont rien créé chez Klipso ;
 * - **postérieurs au dernier recalcul reco** : avant, soit le devis est devenu une
 *   vente et `stockDisponible` le compte déjà, soit il traîne sans être converti. On
 *   choisit de ne pas décompter indéfiniment un vieux devis, au prix d'un trou
 *   résiduel : geler du stock sur des devis abandonnés bloquerait des ventes réelles,
 *   ce qui est la pire des deux erreurs.
 */
export async function fetchPendingExportedQuantities(
  prisma: PrismaService,
  scope: KlipsoPendingExportScope,
): Promise<Map<string, number>> {
  const stockRefreshedAt = await findStockRefreshedAt(prisma, scope.sessionId);

  const exports = await prisma.klipsoBasketExport.findMany({
    where: {
      sessionId: scope.sessionId,
      status: 'SUCCESS',
      simulated: false,
      ...(stockRefreshedAt ? { exportedAt: { gt: stockRefreshedAt } } : {}),
      NOT: {
        exhibitorId: scope.exhibitorId,
        salespersonId: scope.salespersonId,
      },
    },
    // `lines` uniquement : `requestPayload`/`responsePayload` portent les corps Gaia
    // complets, inutiles ici et lourds à charger. Le tri décroissant permet de ne
    // garder que le premier de chaque lignée, c'est-à-dire le plus récent.
    orderBy: { exportedAt: 'desc' },
    select: {
      exhibitorId: true,
      salespersonId: true,
      lines: true,
    },
  });

  const seenLineages = new Set<string>();
  const pendingByProductId = new Map<string, number>();
  for (const record of exports) {
    const lineage = `${record.exhibitorId ?? ''}|${record.salespersonId ?? ''}`;
    if (seenLineages.has(lineage)) {
      // Devis plus ancien de la même lignée : déjà remplacé, il n'engage plus rien.
      continue;
    }
    seenLineages.add(lineage);
    if (!Array.isArray(record.lines)) {
      continue;
    }
    for (const line of record.lines) {
      if (!isLineSnapshot(line)) {
        continue;
      }
      const current = pendingByProductId.get(line.productId) ?? 0;
      pendingByProductId.set(line.productId, current + readQuantity(line));
    }
  }
  return pendingByProductId;
}
