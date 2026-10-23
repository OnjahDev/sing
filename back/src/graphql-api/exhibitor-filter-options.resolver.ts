import { ForbiddenException } from '@nestjs/common';
import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { ExhibitorFilterOptionsService } from './exhibitor-filter-options.service';

@Resolver()
export class ExhibitorFilterOptionsResolver {
  constructor(private readonly options: ExhibitorFilterOptionsService) {}

  @Query('exhibitorFilterOptions')
  async exhibitorFilterOptions(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('salespersonId', { nullable: true }) salespersonId: string | null,
  ) {
    const scope = requireRoleSalesperson(ctx);
    let effectiveSalespersonId = salespersonId?.trim() || null;
    if (scope) {
      if (
        effectiveSalespersonId != null &&
        effectiveSalespersonId !== scope.salespersonId
      ) {
        throw new ForbiddenException('Accès refusé');
      }
      effectiveSalespersonId = scope.salespersonId;
    }
    return this.options.listCountries(sessionId, effectiveSalespersonId);
  }
}
