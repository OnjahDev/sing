import type { Exhibitor, Salesperson } from '@prisma/client';
import type { RecommendationCartWithItems } from '../graphql-api/recommendation-cart.service';
import {
  COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION,
  type CommercialActionPlanStructuredContent,
} from './commercial-action-plan-content.types';
import type { LlmStructuredOutput } from './llm-output.schema';

export type AssembleParams = {
  llmOutput: LlmStructuredOutput;
  cart: RecommendationCartWithItems;
  exhibitor: Exhibitor;
  salesperson: Salesperson | null;
  locale: string;
  generatedAt?: Date;
};

/**
 * Mappe la sortie LLM validée + métadonnées DB → contenu structuré final stocké
 * en JSON dans `CommercialActionPlan.content`.
 */
export function assembleStructuredContent(
  params: AssembleParams,
): CommercialActionPlanStructuredContent {
  const salespersonName =
    params.salesperson?.name?.trim() ||
    params.exhibitor.salesRepName?.trim() ||
    'Commercial';

  return {
    schemaVersion: COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION,
    exhibitor: {
      id: params.exhibitor.id,
      name: params.exhibitor.companyName,
    },
    salesperson: {
      id: params.salesperson?.id ?? params.cart.salespersonId,
      name: salespersonName,
    },
    generatedAt: (params.generatedAt ?? new Date()).toISOString(),
    locale: params.llmOutput.locale || params.locale,
    brief1: params.llmOutput.brief1,
    brief2: params.llmOutput.brief2,
    brief3: params.llmOutput.brief3,
  };
}
