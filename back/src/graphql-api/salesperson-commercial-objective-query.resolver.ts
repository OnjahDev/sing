import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { SalespersonCommercialObjectiveService } from './salesperson-commercial-objective.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class SalespersonCommercialObjectiveQueryResolver {
  constructor(
    private readonly service: SalespersonCommercialObjectiveService,
    private readonly sessions: SessionService,
  ) {}

  @Query('salespersonCommercialObjectives')
  async salespersonCommercialObjectives(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    return this.service.listForSession(sessionId);
  }
}
