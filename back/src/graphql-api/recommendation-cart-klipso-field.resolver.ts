import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { PrismaService } from '../prisma/prisma.service';
import { KlipsoExportStateService } from '../klipso/klipso-export-state.service';
import { parseWithdrawnProductsNotice } from '../data-import/retired-products-cart-cleanup';
import type { RecommendationCartWithItems } from './recommendation-cart.service';

@Resolver('RecommendationCart')
export class RecommendationCartKlipsoFieldResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exportState: KlipsoExportStateService,
  ) {}

  @ResolveField('klipsoExportState')
  async klipsoExportState(@Parent() cart: RecommendationCartWithItems) {
    const exhibitor = await this.prisma.exhibitor.findUniqueOrThrow({
      where: { id: cart.exhibitorId },
      select: {
        sessionId: true,
        calypsoDossierId: true,
        klipsoSocieteId: true,
        klipsoIndividuId: true,
      },
    });
    const contentHash = this.exportState.computeContentHashForCart(
      cart,
      exhibitor,
    );
    return this.exportState.resolveExportState({
      sessionId: exhibitor.sessionId,
      exhibitorId: cart.exhibitorId,
      salespersonId: cart.salespersonId,
      currentHash: contentHash,
    });
  }

  /** Products the morning import removed because Klipso withdrew them from sale (#50). */
  @ResolveField('withdrawnProducts')
  withdrawnProducts(@Parent() cart: RecommendationCartWithItems) {
    return parseWithdrawnProductsNotice(cart.withdrawnProductsNotice);
  }

  @ResolveField('lastKlipsoExport')
  async lastKlipsoExport(@Parent() cart: RecommendationCartWithItems) {
    const exhibitor = await this.prisma.exhibitor.findUniqueOrThrow({
      where: { id: cart.exhibitorId },
      select: {
        sessionId: true,
        calypsoDossierId: true,
        klipsoSocieteId: true,
        klipsoIndividuId: true,
      },
    });
    const contentHash = this.exportState.computeContentHashForCart(
      cart,
      exhibitor,
    );
    const matching = await this.exportState.findSuccessfulExportByContentHash({
      sessionId: exhibitor.sessionId,
      exhibitorId: cart.exhibitorId,
      salespersonId: cart.salespersonId,
      contentHash,
    });
    if (!matching) {
      return null;
    }
    return {
      id: matching.id,
      gaiaPanierId: matching.gaiaPanierId,
      noPanier: matching.noPanier,
      etat: matching.etat,
      simulated: matching.simulated,
      exportedAt: matching.exportedAt,
      salespersonName: null,
      totalAmount: matching.totalAmount?.toString() ?? null,
      currency: matching.currency,
      klipsoUrl: null,
      lines: this.exportState.parseLines(matching.lines).map((line) => ({
        productId: line.productId,
        gaiaLigneId: line.gaiaLigneId ?? null,
        code: line.code,
        name: line.nameFr,
        basePrice: line.basePrice,
        currency: line.currency,
      })),
    };
  }
}
