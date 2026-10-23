import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { SessionSalespeopleService } from './session-salespeople.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class SessionSecondarySalespeopleQueryResolver {
  constructor(
    private readonly sessionSalespeople: SessionSalespeopleService,
    private readonly sessions: SessionService,
  ) {}

  @Query('sessionSecondarySalespeople')
  async sessionSecondarySalespeople(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    return this.sessionSalespeople.listSessionSalespeople(sessionId);
  }
}
