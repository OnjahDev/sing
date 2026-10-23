import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { VasCatalogTreeService } from './vas-catalog-tree.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class VasCatalogTreeQueryResolver {
  constructor(
    private readonly tree: VasCatalogTreeService,
    private readonly sessions: SessionService,
  ) {}

  @Query('vasCatalogTree')
  async vasCatalogTree(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('category', { nullable: true }) category: string | null,
    @Args('subFamily', { nullable: true }) subFamily: string | null,
    @Args('subSubFamily', { nullable: true }) subSubFamily: string | null,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    return this.tree.buildTree({
      sessionId,
      category,
      subFamily,
      subSubFamily,
    });
  }
}
