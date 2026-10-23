export type CommercialActionPlanProductPitch = {
  productId: string;
  name: string;
  argument: string;
};

export type CommercialActionPlanBrief3 = {
  contact: string;
  callAngle: string;
  productPitches: CommercialActionPlanProductPitch[];
};

export type CommercialActionPlanParty = {
  id: string;
  name: string;
};

/** Contenu structuré stocké en JSON dans `CommercialActionPlan.content`. */
export type CommercialActionPlanStructuredContent = {
  schemaVersion: number;
  exhibitor: CommercialActionPlanParty;
  salesperson: CommercialActionPlanParty;
  generatedAt: string;
  locale: string;
  brief1: string;
  brief2: string;
  brief3: CommercialActionPlanBrief3;
};

/** Contenu persisté en JSON (brief1/brief2 lus via ExhibitorBriefSet). */
export type StoredCommercialActionPlanContent = Omit<
  CommercialActionPlanStructuredContent,
  'brief1' | 'brief2'
>;

export const COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION = 1;
