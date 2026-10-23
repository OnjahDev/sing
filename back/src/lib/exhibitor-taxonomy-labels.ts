import type { ExhibitorFidelity } from '@prisma/client';
import type { OutputLocale } from '../commercial-action-plan/output-locale';
import { resolveOutputLocale } from '../commercial-action-plan/output-locale';
import {
  FIDELITY_BY_LABEL,
  labelsForTaxonomyCode,
  loadSessionTaxonomy,
  type SessionTaxonomy,
} from './exhibitor-taxonomy';
import type { PrismaClient } from '@prisma/client';

function pickLocaleLabel(
  labels: { fr: string; en: string },
  locale: OutputLocale,
): string {
  return locale === 'en-GB' ? labels.en : labels.fr;
}

function labelFromFidelity(
  code: ExhibitorFidelity,
  locale: OutputLocale,
): string {
  const hit = Object.values(FIDELITY_BY_LABEL).find((e) => e.code === code);
  if (!hit) {
    return code;
  }
  return pickLocaleLabel(hit, locale);
}

/** Libellé métier de fidélité salon (ex. « Ultra fidèle », pas `ULTRA_LOYAL`). */
export function exhibitorFidelityLabel(
  code: ExhibitorFidelity,
  locale?: string,
): string {
  return labelFromFidelity(code, resolveOutputLocale(locale));
}

/** Libellé métier du domaine d'activité depuis la taxonomie session. */
export async function exhibitorActivityDomainLabel(
  prisma: PrismaClient,
  sessionId: string,
  code: string | null | undefined,
  locale?: string,
): Promise<string> {
  if (!code) {
    return '';
  }
  const tax = await loadSessionTaxonomy(prisma, sessionId);
  const lang = resolveOutputLocale(locale) === 'en-GB' ? 'en' : 'fr';
  return labelsForTaxonomyCode(tax, 'ACTIVITY_DOMAIN', code, lang);
}

/** Libellé métier depuis la taxonomie session (implantation / catégorie / domaine). */
export async function exhibitorTaxonomyLabel(
  prisma: PrismaClient,
  sessionId: string,
  dimension: 'IMPLANTATION' | 'ACTIVITY_CATEGORY' | 'ACTIVITY_DOMAIN',
  code: string | null | undefined,
  locale?: string,
): Promise<string> {
  if (!code) {
    return '';
  }
  const tax = await loadSessionTaxonomy(prisma, sessionId);
  const lang = resolveOutputLocale(locale) === 'en-GB' ? 'en' : 'fr';
  return labelsForTaxonomyCode(tax, dimension, code, lang);
}

/** Sync helper when SessionTaxonomy is already loaded. */
export function activityDomainLabelFromTaxonomy(
  tax: SessionTaxonomy,
  code: string | null | undefined,
  locale?: string,
): string {
  if (!code) {
    return '';
  }
  const lang = resolveOutputLocale(locale) === 'en-GB' ? 'en' : 'fr';
  return labelsForTaxonomyCode(tax, 'ACTIVITY_DOMAIN', code, lang);
}

/** Nom de pays lisible à partir d'un code ISO (ex. « France », pas `FR`). */
export function countryDisplayName(
  code: string | null | undefined,
  locale?: string,
): string {
  const trimmed = code?.trim().toUpperCase();
  if (!trimmed || trimmed.length !== 2) {
    return '';
  }
  const lang = resolveOutputLocale(locale) === 'en-GB' ? 'en' : 'fr';
  try {
    return (
      new Intl.DisplayNames([lang], { type: 'region' }).of(trimmed) ?? trimmed
    );
  } catch {
    return trimmed;
  }
}

/** Libellé produit catalogue selon la locale utilisateur. */
export function productDisplayName(
  product: { nameFr: string; nameEn: string },
  locale?: string,
): string {
  const resolved = resolveOutputLocale(locale);
  if (resolved === 'en-GB') {
    const en = product.nameEn?.trim();
    if (en) {
      return en;
    }
  }
  const fr = product.nameFr?.trim();
  if (fr) {
    return fr;
  }
  return product.nameEn?.trim() ?? '';
}
