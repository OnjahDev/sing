import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { PromptCatalogService } from '../commercial-action-plan/prompt-catalog.service';

@Resolver()
export class PromptCatalogQueryResolver {
  constructor(private readonly catalog: PromptCatalogService) {}

  @Query('prompts')
  async prompts(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.catalog.loadCatalog(sessionId);
  }
}
