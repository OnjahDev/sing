import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { SessionCommercialObjectiveService } from './session-commercial-objective.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class SessionCommercialObjectiveQueryResolver {
  constructor(
    private readonly service: SessionCommercialObjectiveService,
    private readonly sessions: SessionService,
  ) {}

  @Query('sessionCommercialObjective')
  async sessionCommercialObjective(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    return this.service.findBySessionId(sessionId);
  }
}
