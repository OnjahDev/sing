import {
  PLAN_DOC_TITLE,
  PLAN_SECTION_BRIEF_1,
  PLAN_SECTION_BRIEF_2,
  PLAN_SECTION_BRIEF_3,
  PLAN_SUBSECTION_PRODUCT_PITCHES,
} from "./commercial-action-plan-markdown-sections";

export type CommercialActionPlanProductInput = {
  id: string;
  name: string;
};

export type CommercialActionPlanContent = {
  markdown: string;
};

const MOCK_BRIEF3_CONTACT_FR =
  "Marie Dupont — Directrice marketing (fictif, Salesforce)";
const MOCK_BRIEF3_CONTACT_EN =
  "Marie Dupont — Marketing Director (fictional, Salesforce)";

const MOCK_BRIEF3_ANGLE_FR =
  "Relancer les outils de communication Silmo avant clôture des inscriptions, en s'appuyant sur la sélection validée et l'absence d'engagement VAS à date sur le salon 2026.";
const MOCK_BRIEF3_ANGLE_EN =
  "Follow up on Silmo communication tools before registration closes, based on the validated selection and no VAS commitment on the 2026 show to date.";

const MOCK_PRODUCT_PITCHES_FR = [
  "Renforcez votre visibilité auprès des acheteurs internationaux avant le salon.",
  "Prolongez la fréquentation de votre stand grâce à un levier hors-stand éprouvé sur Silmo.",
  "Capitalisez sur un format largement choisi par les exposants de votre segment.",
];

const MOCK_PRODUCT_PITCHES_EN = [
  "Strengthen visibility among international buyers ahead of the show.",
  "Extend footfall to your stand with an off-stand format widely used at Silmo.",
  "Build on a format commonly chosen by exhibitors in your segment.",
];

function isEnglishLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith("en");
}

function getMockBrief1(exhibitorName: string, locale: string): string {
  if (isEnglishLocale(locale)) {
    return `${exhibitorName} has been a loyal Silmo exhibitor (8th edition) with a 2026 stand of 24 m² stable vs N-1, and remains a non-buyer of communication tools. The exhibitor's sector is Frames 6 - Fashion design. The opportunity on this account: no communication package engaged to date despite an estimated potential of €18k. ${exhibitorName} stated an objective focused on On-show visibility and Post-show communication.`;
  }
  return `${exhibitorName} est fidèle au salon (8e édition), avec un stand 2026 de 24 m² stable vs N-1, et reste non-acheteur d'outils de communication. Le domaine de l'exposant est Montures 6 - Fashion design. L'opportunité sur ce compte : aucun outil de communication engagé à date malgré un potentiel estimé à 18 k€. ${exhibitorName} a exprimé un objectif centré autour de Visibilité sur le salon et Communication post-salon.`;
}

function getMockBrief2(locale: string): string {
  if (isEnglishLocale(locale)) {
    return "Signals from the last six months: a sun collection launch presented at MIDO in February, confirmed attendance at the regional Opéra Munich trade show in March, and the appointment of a European sales director in eyewear equipment. These items point to active commercial momentum on the premium segment.";
  }
  return "Signaux des six derniers mois : lancement d'une collection solaire présentée au MIDO en février, participation confirmée au salon régional Opéra de Munich en mars, et nomination d'un directeur commercial Europe sur l'équipement de la filière. Ces éléments confirment une dynamique commerciale active sur le segment premium.";
}

function buildProductPitchLines(
  products: CommercialActionPlanProductInput[],
  locale: string,
): string {
  if (products.length === 0) {
    return isEnglishLocale(locale)
      ? "- (no product selected)"
      : "- (aucun produit sélectionné)";
  }
  const pitches = isEnglishLocale(locale)
    ? MOCK_PRODUCT_PITCHES_EN
    : MOCK_PRODUCT_PITCHES_FR;
  return products
    .map((p, index) => {
      const pitch = pitches[index % pitches.length];
      return `- **${p.name}** : ${pitch}`;
    })
    .join("\n");
}

export function buildCommercialActionPlanContent(params: {
  exhibitorName: string;
  salespersonName: string;
  products: CommercialActionPlanProductInput[];
  locale: string;
  generatedAt?: Date;
}): CommercialActionPlanContent {
  const date = params.generatedAt ?? new Date();
  const dateLabel = new Intl.DateTimeFormat(params.locale, {
    dateStyle: "medium",
  }).format(date);

  const en = isEnglishLocale(params.locale);
  const brief1 = getMockBrief1(params.exhibitorName, params.locale);
  const brief2 = getMockBrief2(params.locale);
  const contact = en ? MOCK_BRIEF3_CONTACT_EN : MOCK_BRIEF3_CONTACT_FR;
  const callAngle = en ? MOCK_BRIEF3_ANGLE_EN : MOCK_BRIEF3_ANGLE_FR;
  const productLines = buildProductPitchLines(params.products, params.locale);

  const angleLabel = en ? "Call angle" : "Angle d'appel";
  const exhibitorLabel = en ? "Exhibitor" : "Exposant";

  const markdown = `# ${PLAN_DOC_TITLE}

**Date** : ${dateLabel}
**Commercial** : ${params.salespersonName}
**${exhibitorLabel}** : ${params.exhibitorName}

## ${PLAN_SECTION_BRIEF_1}

${brief1}

## ${PLAN_SECTION_BRIEF_2}

${brief2}

## ${PLAN_SECTION_BRIEF_3}

**Contact** : ${contact}
**${angleLabel}** : ${callAngle}

### ${PLAN_SUBSECTION_PRODUCT_PITCHES}
${productLines}`;

  return { markdown };
}

export function planTabLabel(createdAtIso: string, locale: string): string {
  const d = new Date(createdAtIso);
  const formatted = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  return formatted;
}
