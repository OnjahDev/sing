import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  fetchKlipsoProductLimits,
  type KlipsoProductLimits,
} from './klipso-product-limits.query';
import {
  fetchPendingExportedQuantities,
  type KlipsoPendingExportScope,
} from './klipso-pending-exports.query';
import {
  findKlipsoQuantityViolations,
  formatKlipsoQuantityViolations,
  type KlipsoQuantityLine,
} from './klipso-quantity-rules';

/**
 * Point de contrôle appelant. Détermine la conduite à tenir quand le datalake est
 * configuré mais injoignable :
 * - `cart` : la mise au panier est un brouillon interne, rien ne part chez Klipso —
 *   on laisse passer et on journalise (fail-open) ;
 * - `export` : le devis part réellement dans Klipso et LENI a confirmé (#50738) que
 *   Gaia ne rattrape rien — on bloque (fail-closed).
 */
export type KlipsoQuantityCheckpoint = 'cart' | 'export';

/**
 * Garde-fou des quantités envoyées à Klipso : disponibilité et plafond de ligne
 * (`QteMaxi`).
 *
 * La disponibilité croise trois sources (cf. `klipso-quantity-rules`) :
 * - `Product.stockDisponible`, le stock du catalogue VAS, lu en base locale ;
 * - `klipso.stock.QteDisponible`, lu en direct dans le datalake ;
 * - les quantités déjà engagées par les autres devis actifs du salon, qu'aucune des
 *   deux premières ne voit tant que le devis n'est pas devenu une vente.
 *
 * Lecture live du lake et non colonne persistée : le stock peut changer entre la mise
 * au panier et l'envoi du devis, c'est précisément la raison pour laquelle Marie
 * Dartigues demande deux points de contrôle. À noter tout de même que le datalake est
 * une réplique, pas du temps réel — c'est le meilleur filet disponible, l'API Gaia
 * n'en proposant aucun.
 *
 * Le contrôle catalogue, lui, tourne toujours : il ne dépend que de Postgres. C'est ce
 * qui garantit que le serveur ne contredit plus l'UI, qui bloque déjà sur
 * `stockDisponible` (badge « Épuisé », bouton d'ajout désactivé).
 */
@Injectable()
export class KlipsoQuantityGuardService {
  private readonly logger = new Logger(KlipsoQuantityGuardService.name);

  constructor(
    private readonly datalake: DatalakeSqlService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Lève une `BadRequestException` si une ligne dépasse le stock ou le plafond Klipso.
   * Sans datalake configuré (dev, CI), seule la partie Klipso du contrôle est ignorée,
   * avec un avertissement : c'est l'absence d'environnement, pas une panne.
   *
   * `scope` désigne la lignée d'export en cours, exclue du décompte des devis actifs
   * puisque le nouvel export remplacera le sien.
   */
  async assertQuantitiesAllowed(
    lines: readonly KlipsoQuantityLine[],
    checkpoint: KlipsoQuantityCheckpoint,
    scope?: KlipsoPendingExportScope,
  ): Promise<void> {
    if (lines.length === 0) {
      return;
    }

    const availabilityByProductId = await this.fetchCatalogAvailability(lines);
    // Sans lignée fournie, on ne saurait pas quel devis exclure du décompte et on
    // refuserait au commercial d'augmenter sa propre quantité. Mieux vaut alors s'en
    // tenir aux deux sources de stock.
    const pendingByProductId = scope
      ? await fetchPendingExportedQuantities(this.prisma, scope)
      : new Map<string, number>();

    let limitsById: ReadonlyMap<string, KlipsoProductLimits> = new Map();
    const klipsoProduitIds = lines
      .map((line) => line.klipsoProduitId?.trim())
      .filter((id): id is string => !!id);

    if (klipsoProduitIds.length > 0) {
      if (!this.datalake.isConfigured()) {
        this.logger.warn(
          `Contrôle Klipso des quantités ignoré (${checkpoint}) : DATALAKE_SQL_* non configuré. Le stock catalogue reste opposé.`,
        );
      } else {
        try {
          limitsById = await fetchKlipsoProductLimits(
            this.datalake,
            klipsoProduitIds,
          );
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          if (checkpoint === 'export') {
            this.logger.error(
              `Contrôle des quantités Klipso impossible avant export : ${detail}`,
            );
            throw new BadRequestException(
              'Contrôle de disponibilité Klipso impossible (datalake injoignable) — export bloqué, réessayez plus tard.',
            );
          }
          this.logger.warn(
            `Contrôle Klipso des quantités ignoré à la mise au panier (datalake injoignable) : ${detail}`,
          );
        }
      }
    }

    const violations = findKlipsoQuantityViolations(
      lines,
      limitsById,
      availabilityByProductId,
      pendingByProductId,
    );
    if (violations.length > 0) {
      throw new BadRequestException(formatKlipsoQuantityViolations(violations));
    }
  }

  /**
   * `Product.stockDisponible` par identifiant produit. C'est la valeur qu'affiche le
   * catalogue et sur laquelle l'UI bloque déjà ; l'opposer ici aligne le serveur sur
   * ce que voit le commercial.
   */
  private async fetchCatalogAvailability(
    lines: readonly KlipsoQuantityLine[],
  ): Promise<Map<string, number | null>> {
    const productIds = [
      ...new Set(
        lines
          .map((line) => line.productId?.trim())
          .filter((id): id is string => !!id),
      ),
    ];
    if (productIds.length === 0) {
      return new Map();
    }
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, stockDisponible: true },
    });
    return new Map(products.map((p) => [p.id, p.stockDisponible]));
  }
}
