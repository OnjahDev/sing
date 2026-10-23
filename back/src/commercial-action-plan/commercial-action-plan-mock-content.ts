import type { RecommendationCartWithItems } from '../graphql-api/recommendation-cart.service';
import type { Exhibitor, Salesperson } from '@prisma/client';
import type { ActivePromptIds } from '../app-settings/app-setting.service';
import {
  COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION,
  type CommercialActionPlanStructuredContent,
} from './commercial-action-plan-content.types';

const MOCK_BRIEF3_CONTACT_FR =
  'Marie Dupont — Directrice marketing (fictif, Salesforce)';
const MOCK_BRIEF3_CONTACT_EN =
  'Marie Dupont — Marketing Director (fictional, Salesforce)';

const MOCK_BRIEF3_ANGLE_FR =
  "Relancer les outils de communication Silmo avant clôture des inscriptions, en s'appuyant sur la sélection validée et l'absence d'engagement VAS à date sur le salon 2026.";
const MOCK_BRIEF3_ANGLE_EN =
  'Follow up on Silmo communication tools before registration closes, based on the validated selection and no VAS commitment on the 2026 show to date.';

const MOCK_PRODUCT_PITCHES_FR = [
  'Renforcez votre visibilité auprès des acheteurs internationaux avant le salon.',
  'Prolongez la fréquentation de votre stand grâce à un levier hors-stand éprouvé sur Silmo.',
  'Capitalisez sur un format largement choisi par les exposants de votre segment.',
];

const MOCK_PRODUCT_PITCHES_EN = [
  'Strengthen visibility among international buyers ahead of the show.',
  'Extend footfall to your stand with an off-stand format widely used at Silmo.',
  'Build on a format commonly chosen by exhibitors in your segment.',
];

function isEnglishLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith('en');
}

function getMockBrief1(exhibitorName: string, locale: string): string {
  if (isEnglishLocale(locale)) {
    return `${exhibitorName} has been a loyal Silmo exhibitor (8th edition) with a 2026 stand of 24 m² stable vs N-1, and remains a non-buyer of communication tools. The exhibitor's sector is Frames 6 - Fashion design. The opportunity on this account: no communication package engaged to date despite an estimated potential of €18k. ${exhibitorName} stated an objective focused on On-show visibility and Post-show communication.`;
  }
  return `${exhibitorName} est fidèle au salon (8e édition), avec un stand 2026 de 24 m² stable vs N-1, et reste non-acheteur d'outils de communication. Le domaine de l'exposant est Montures 6 - Fashion design. L'opportunité sur ce compte : aucun outil de communication engagé à date malgré un potentiel estimé à 18 k€. ${exhibitorName} a exprimé un objectif centré autour de Visibilité sur le salon et Communication post-salon.`;
}

function getMockBrief2(locale: string): string {
  if (isEnglishLocale(locale)) {
    return 'Signals from the last six months: a sun collection launch presented at MIDO in February, confirmed attendance at the regional Opéra Munich trade show in March, and the appointment of a European sales director in eyewear equipment. These items point to active commercial momentum on the premium segment.';
  }
  return "Signaux des six derniers mois : lancement d'une collection solaire présentée au MIDO en février, participation confirmée au salon régional Opéra de Munich en mars, et nomination d'un directeur commercial Europe sur l'équipement de la filière. Ces éléments confirment une dynamique commerciale active sur le segment premium.";
}

export function buildMockBrief1(params: {
  exhibitor: Exhibitor;
  locale?: string;
}): string {
  const locale = params.locale ?? 'fr-FR';
  return getMockBrief1(params.exhibitor.companyName, locale);
}

export function buildMockBrief2(params: { locale?: string }): string {
  return getMockBrief2(params.locale ?? 'fr-FR');
}

export function buildMockBriefSet(params: {
  exhibitor: Exhibitor;
  locale?: string;
  activePromptIds?: ActivePromptIds;
}): { brief1: string; brief2: string } {
  void params.activePromptIds;
  const locale = params.locale ?? 'fr-FR';
  return {
    brief1: getMockBrief1(params.exhibitor.companyName, locale),
    brief2: getMockBrief2(locale),
  };
}

export function buildMockPitchContent(params: {
  cart: RecommendationCartWithItems;
  exhibitor: Exhibitor;
  salesperson: Salesperson | null;
  briefs: { brief1: string; brief2: string };
  locale?: string;
  generatedAt?: Date;
}): CommercialActionPlanStructuredContent {
  const locale = params.locale ?? 'fr-FR';
  const generatedAt = (params.generatedAt ?? new Date()).toISOString();
  const exhibitorName = params.exhibitor.companyName;
  const salespersonName =
    params.salesperson?.name?.trim() ||
    params.exhibitor.salesRepName?.trim() ||
    'Commercial';

  const pitchesFr = MOCK_PRODUCT_PITCHES_FR;
  const pitchesEn = MOCK_PRODUCT_PITCHES_EN;
  const pitches = isEnglishLocale(locale) ? pitchesEn : pitchesFr;

  const productPitches = params.cart.items.map((item, index) => ({
    productId: item.product.id,
    name: isEnglishLocale(locale) ? item.product.nameEn : item.product.nameFr,
    argument: pitches[index % pitches.length] ?? pitches[0] ?? '',
  }));

  return {
    schemaVersion: COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION,
    exhibitor: {
      id: params.exhibitor.id,
      name: exhibitorName,
    },
    salesperson: {
      id: params.salesperson?.id ?? params.cart.salespersonId,
      name: salespersonName,
    },
    generatedAt,
    locale,
    brief1: params.briefs.brief1,
    brief2: params.briefs.brief2,
    brief3: {
      contact: isEnglishLocale(locale)
        ? MOCK_BRIEF3_CONTACT_EN
        : MOCK_BRIEF3_CONTACT_FR,
      callAngle: isEnglishLocale(locale)
        ? MOCK_BRIEF3_ANGLE_EN
        : MOCK_BRIEF3_ANGLE_FR,
      productPitches,
    },
  };
}

export type MockRelanceEmail = { subject: string; body: string };

/** Brouillon de mail de relance fictif (mode MOCK), sans appel LLM. */
export function buildMockRelanceEmail(params: {
  exhibitor: Exhibitor;
  salesperson: Salesperson | null;
  products: Array<{ nameFr: string; nameEn: string }>;
  contactDisplayName: string;
  locale?: string;
}): MockRelanceEmail {
  const locale = params.locale ?? 'fr-FR';
  const english = isEnglishLocale(locale);
  const salespersonName =
    params.salesperson?.name?.trim() ||
    params.exhibitor.salesRepName?.trim() ||
    (english ? 'Sales team' : 'Le commercial');
  const productNames = params.products.map((product) =>
    english ? product.nameEn : product.nameFr,
  );

  if (english) {
    const greeting = params.contactDisplayName.trim()
      ? `Hello ${params.contactDisplayName.trim()},`
      : 'Hello,';
    const bullets =
      productNames.length > 0
        ? productNames.map((name) => `• ${name}`).join('\n')
        : '';
    const body = [
      greeting,
      'We tried to reach you by phone over the past few days, without success.',
      'You have exhibited at Silmo for several editions. In addition to your stand, we can help you be even more visible at the show with:',
      bullets,
      'If these tools are of interest, or if you have other communication channels you would like to activate at the show, here are my available slots to discuss over the coming days: [to complete: your slots].',
      `${salespersonName}\nSilmo 2026, Comexposium`,
    ]
      .filter((block) => block.length > 0)
      .join('\n\n');
    return { subject: 'Silmo 2026: your visibility at the show', body };
  }

  const greeting = params.contactDisplayName.trim()
    ? `Bonjour ${params.contactDisplayName.trim()},`
    : 'Bonjour,';
  const bullets =
    productNames.length > 0
      ? productNames.map((name) => `• ${name}`).join('\n')
      : '';
  const body = [
    greeting,
    'Nous avons cherché à vous joindre par téléphone ces derniers jours, sans succès.',
    "Vous participez à Silmo depuis plusieurs éditions. En complément de votre stand, nous vous proposons d'être encore plus visible sur le salon grâce à :",
    bullets,
    "Si ces outils vous intéressent, ou si vous avez d'autres moyens de communication que vous souhaitez activer sur le salon, voici mes disponibilités pour en échanger ces prochains jours : [à compléter : vos créneaux].",
    `${salespersonName}\nSilmo 2026, Comexposium`,
  ]
    .filter((block) => block.length > 0)
    .join('\n\n');
  return { subject: 'Silmo 2026 : votre visibilité sur le salon', body };
}

/** @deprecated Utiliser buildMockBriefSet + buildMockPitchContent */
export function buildMockCommercialActionPlanContent(params: {
  cart: RecommendationCartWithItems;
  exhibitor: Exhibitor;
  salesperson: Salesperson | null;
  locale?: string;
  generatedAt?: Date;
}): CommercialActionPlanStructuredContent {
  const briefs = buildMockBriefSet({
    exhibitor: params.exhibitor,
    locale: params.locale,
  });
  return buildMockPitchContent({ ...params, briefs });
}
