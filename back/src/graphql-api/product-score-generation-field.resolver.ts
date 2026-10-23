import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { ProductScoreGeneration } from '@prisma/client';
import { currentDataLakeSession } from '../lib/current-datalake-session';

type ProductScoreGenerationWithSession = ProductScoreGeneration & {
  session?: { dataLakeSessionLabel: string } | null;
};

@Resolver('ProductScoreGeneration')
export class ProductScoreGenerationFieldResolver {
  @ResolveField('dataLakeSession')
  dataLakeSession(
    @Parent() generation: ProductScoreGenerationWithSession,
  ): string {
    const value = generation.session?.dataLakeSessionLabel?.trim();
    return value || currentDataLakeSession();
  }

  @ResolveField('exhibitorCount')
  exhibitorCount(@Parent() generation: ProductScoreGeneration): number {
    return generation.exhibitorCount ?? 0;
  }
}
