import { Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { SalespersonCatalogService } from './salesperson-catalog.service';

@Resolver('Me')
export class MeQueryResolver {
  constructor(private readonly salespeople: SalespersonCatalogService) {}

  @Query('me')
  async me(@Context() ctx: GraphqlRequestContext) {
    const scope = ctx.scope;
    if (!scope) {
      return null;
    }
    const salesperson = scope.salespersonId
      ? await this.salespeople.findById(scope.salespersonId)
      : null;
    return {
      id: scope.user.id,
      email: scope.user.email,
      name: scope.user.name,
      role: scope.role,
      salesperson,
    };
  }
}
