import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { isComexposiumCommercialEmail } from '../lib/salesperson-upsert';

@Resolver('Salesperson')
export class SalespersonFieldResolver {
  @ResolveField('isComexposium')
  isComexposium(@Parent() salesperson: { email: string }): boolean {
    return isComexposiumCommercialEmail(salesperson.email);
  }
}
