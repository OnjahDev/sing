import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import { sessionCurrentLabel } from './edition-context.util';
import { SessionService } from '../session/session.service';

const SESSION_REVENUE_CURRENCY = 'EUR';

@Resolver()
export class SessionRevenueQueryResolver {
  constructor(
    private readonly datalake: DatalakeSqlService,
    private readonly sessions: SessionService,
  ) {}

  @Query('sessionRevenue')
  async sessionRevenue(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('vasOnly', { nullable: true, type: () => Boolean })
    vasOnly: boolean | null,
  ) {
    const resolved = await this.sessions.resolveForScope(
      requireScope(ctx),
      sessionId,
    );
    const sessionLabel = sessionCurrentLabel(resolved);
    const vasOnlyFlag = vasOnly ?? false;
    const revenueHt = await this.datalake.getSessionRevenueHt(
      sessionLabel,
      vasOnlyFlag,
    );
    return {
      session: sessionLabel,
      revenueHt,
      currency: SESSION_REVENUE_CURRENCY,
      vasOnly: vasOnlyFlag,
    };
  }
}
