import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { ExhibitorAzureService } from './exhibitor-azure.service';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { sessionCurrentLabel } from './edition-context.util';
import { resolveLakeCompteForExhibitor } from './exhibitor-lake-access';
import { SessionService } from '../session/session.service';

@Resolver()
export class ExhibitorSessionRollupsQueryResolver {
  constructor(
    private readonly exhibitors: ExhibitorCatalogService,
    private readonly lakeExhibitor: ExhibitorAzureService,
    private readonly sessions: SessionService,
  ) {}

  @Query('exhibitorSessionPurchaseRollups')
  async exhibitorSessionPurchaseRollups(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
  ) {
    const resolved = await this.sessions.resolve(sessionId);
    const { companyName } = await resolveLakeCompteForExhibitor(
      ctx,
      exhibitorId,
      this.exhibitors,
    );
    const { edges, hasNextPage, endCursor } =
      await this.lakeExhibitor.listSessionRollupsPaged(
        companyName,
        resolved.codeAnalytique,
        sessionCurrentLabel(resolved),
        first,
        after,
      );
    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor,
      },
    };
  }
}
