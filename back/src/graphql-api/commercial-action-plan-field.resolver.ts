import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { CommercialActionPlanRecord } from './commercial-action-plan.service';
import { parseStoredPlanContent } from '../commercial-action-plan/commercial-action-plan-content.mapper';
import type { CommercialActionPlanStructuredContent } from '../commercial-action-plan/commercial-action-plan-content.types';

@Resolver('CommercialActionPlanProduct')
export class CommercialActionPlanProductFieldResolver {
  @ResolveField('code')
  code(
    @Parent()
    product: CommercialActionPlanRecord['products'][number],
  ): string {
    return product.product?.code ?? '';
  }
}

@Resolver('CommercialActionPlan')
export class CommercialActionPlanFieldResolver {
  @ResolveField('content')
  content(
    @Parent() plan: CommercialActionPlanRecord,
  ): CommercialActionPlanStructuredContent {
    const parsed = parseStoredPlanContent(plan.content);
    const brief1 = plan.briefSet?.brief1 ?? parsed?.brief1 ?? '';
    const brief2 = plan.briefSet?.brief2 ?? parsed?.brief2 ?? '';

    if (parsed) {
      return {
        ...parsed,
        brief1,
        brief2,
        exhibitor: {
          ...parsed.exhibitor,
          id: parsed.exhibitor.id || plan.exhibitorId,
        },
        salesperson: {
          ...parsed.salesperson,
          id: parsed.salesperson.id || plan.salespersonId,
        },
      };
    }

    return {
      schemaVersion: 1,
      exhibitor: { id: plan.exhibitorId, name: '' },
      salesperson: { id: plan.salespersonId, name: '' },
      generatedAt: plan.createdAt.toISOString(),
      locale: 'fr-FR',
      brief1,
      brief2,
      brief3: { contact: '', callAngle: '', productPitches: [] },
    };
  }
}
