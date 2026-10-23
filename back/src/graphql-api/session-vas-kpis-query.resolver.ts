import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import { sessionCurrentLabel } from './edition-context.util';
import { SessionService } from '../session/session.service';

const CURRENCY_EUR = 'EUR';

@Resolver()
export class SessionVasKpisQueryResolver {
  constructor(
    private readonly datalake: DatalakeSqlService,
    private readonly sessions: SessionService,
  ) {}

  @Query('sessionVasPenetration')
  async sessionVasPenetration(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    const resolved = await this.sessions.resolveForScope(
      requireScope(ctx),
      sessionId,
    );
    const sessionLabel = sessionCurrentLabel(resolved);
    const penetrationRate =
      await this.datalake.getSessionVasPenetrationRate(sessionLabel);
    return {
      session: sessionLabel,
      sessionId: resolved.sessionId,
      penetrationRate,
    };
  }

  @Query('sessionVasAverageBasket')
  async sessionVasAverageBasket(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    const resolved = await this.sessions.resolveForScope(
      requireScope(ctx),
      sessionId,
    );
    const sessionLabel = sessionCurrentLabel(resolved);
    const averageBasketHt =
      await this.datalake.getSessionVasAverageBasketHt(sessionLabel);
    return {
      session: sessionLabel,
      sessionId: resolved.sessionId,
      averageBasketHt,
      currency: CURRENCY_EUR,
    };
  }
}
