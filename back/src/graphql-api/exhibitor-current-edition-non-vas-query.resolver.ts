import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { ExhibitorAzureService } from './exhibitor-azure.service';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import {
  sessionCurrentLabel,
  sessionPreviousLabel,
} from './edition-context.util';
import { resolveLakeCompteForExhibitor } from './exhibitor-lake-access';
import { SessionService } from '../session/session.service';

@Resolver()
export class ExhibitorCurrentEditionNonVasQueryResolver {
  constructor(
    private readonly exhibitors: ExhibitorCatalogService,
    private readonly lakeExhibitor: ExhibitorAzureService,
    private readonly sessions: SessionService,
  ) {}

  @Query('exhibitorCurrentEditionNonVas')
  async exhibitorCurrentEditionNonVas(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
  ) {
    const resolved = await this.sessions.resolve(sessionId);
    const { companyName } = await resolveLakeCompteForExhibitor(
      ctx,
      exhibitorId,
      this.exhibitors,
    );
    const sessionCurrent = sessionCurrentLabel(resolved);
    const sessionPrevious = sessionPreviousLabel(resolved);
    return this.lakeExhibitor.getCurrentEditionNonVas(
      companyName,
      resolved.codeAnalytique,
      sessionCurrent,
      sessionPrevious,
    );
  }
}
