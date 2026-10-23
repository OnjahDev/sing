import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { ExhibitorAzureService } from './exhibitor-azure.service';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { sessionCurrentLabel } from './edition-context.util';
import { resolveLakeCompteForExhibitor } from './exhibitor-lake-access';
import { SessionService } from '../session/session.service';

@Resolver()
export class ExhibitorSessionLineItemsQueryResolver {
  constructor(
    private readonly exhibitors: ExhibitorCatalogService,
    private readonly lakeExhibitor: ExhibitorAzureService,
    private readonly sessions: SessionService,
  ) {}

  @Query('exhibitorSessionLineItems')
  async exhibitorSessionLineItems(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('session', { nullable: true }) session: string | null,
    @Args('vasFilter', { nullable: true }) vasFilter: string | null,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
  ) {
    const resolved = await this.sessions.resolve(sessionId);
    const { companyName } = await resolveLakeCompteForExhibitor(
      ctx,
      exhibitorId,
      this.exhibitors,
    );
    const vf =
      vasFilter === 'VAS_ONLY' || vasFilter === 'NON_VAS_ONLY'
        ? vasFilter
        : 'ALL';
    // `session` = label DataLake de l'année cliquée (historique) ; à défaut, l'édition courante du tenant.
    const lakeSession = session?.trim() || sessionCurrentLabel(resolved);
    const { edges, hasNextPage, endCursor } =
      await this.lakeExhibitor.listSessionLineItemsPaged(
        companyName,
        resolved.codeAnalytique,
        sessionCurrentLabel(resolved),
        lakeSession,
        vf,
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
