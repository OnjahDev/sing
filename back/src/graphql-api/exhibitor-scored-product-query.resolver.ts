import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { ExhibitorScoredProductService } from './exhibitor-scored-product.service';

@Resolver()
export class ExhibitorScoredProductQueryResolver {
  constructor(
    private readonly scored: ExhibitorScoredProductService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  private async assertExhibitorAccess(
    ctx: GraphqlRequestContext,
    sessionId: string,
    exhibitorId: string,
  ): Promise<void> {
    const salesScope = requireRoleSalesperson(ctx);
    if (!salesScope) {
      return;
    }
    const exhibitor = await this.exhibitors.findById(exhibitorId, salesScope);
    if (!exhibitor) {
      throw new ForbiddenException('Accès refusé');
    }
    if (exhibitor.sessionId !== sessionId.trim()) {
      throw new BadRequestException('Exposant hors session');
    }
  }

  @Query('exhibitorScoredProducts')
  async exhibitorScoredProducts(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('productScoreGenerationId', { nullable: true })
    productScoreGenerationId: string | null,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    await this.assertExhibitorAccess(ctx, sessionId, exhibitorId);

    const { edges, pageInfo, maxScore } = await this.scored.listPaged({
      sessionId,
      exhibitorId,
      productScoreGenerationId,
      first,
      after,
      search,
    });

    return {
      edges: edges.map((e) => ({
        cursor: e.cursor,
        score: e.score,
        codeMarketingEnriched: e.codeMarketingEnriched,
        frequency: e.frequency,
        recency: e.recency,
        logic: e.logic,
        sousFamille: e.sousFamille,
        sousSousFamille: e.sousSousFamille,
        product: e.product,
      })),
      pageInfo,
      maxScore,
    };
  }

  @Query('exhibitorScoredProductsAll')
  async exhibitorScoredProductsAll(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('productScoreGenerationId', { nullable: true })
    productScoreGenerationId: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    await this.assertExhibitorAccess(ctx, sessionId, exhibitorId);

    const { edges, maxScore } = await this.scored.listAllForExhibitor({
      sessionId,
      exhibitorId,
      productScoreGenerationId: productScoreGenerationId ?? undefined,
      search,
    });

    return {
      edges: edges.map((e) => ({
        cursor: e.cursor,
        score: e.score,
        codeMarketingEnriched: e.codeMarketingEnriched,
        frequency: e.frequency,
        recency: e.recency,
        logic: e.logic,
        sousFamille: e.sousFamille,
        sousSousFamille: e.sousSousFamille,
        product: e.product,
      })),
      pageInfo: {
        hasNextPage: false,
        endCursor: edges.length > 0 ? edges[edges.length - 1].cursor : null,
      },
      maxScore,
    };
  }
}
