import type {
  ExhibitorFidelity,
  PrismaClient,
  TaxonomyDimension,
} from '@prisma/client';

export type TaxonomyLabels = { code: string; fr: string; en: string };

export type SessionTaxonomy = {
  sessionId: string;
  implantation: Record<string, TaxonomyLabels | null>;
  activityCategory: Record<string, TaxonomyLabels | null>;
  activityDomain: Record<string, TaxonomyLabels | null>;
};

/** Fidélité salon — hors table taxonomy (enum Prisma global). */
const FIDELITY_BY_LABEL: Record<string, TaxonomyLabels> = {
  'Ultra fidèle': {
    code: 'ULTRA_LOYAL',
    fr: 'Ultra fidèle',
    en: 'Ultra loyal',
  },
  Nouveau: { code: 'NEW', fr: 'Nouveau', en: 'New' },
  'Fidèle (Ancien Exposant)': {
    code: 'LOYAL_FORMER_EXHIBITOR',
    fr: 'Fidèle (Ancien Exposant)',
    en: 'Loyal (former exhibitor)',
  },
  Abandonniste: { code: 'CHURNED', fr: 'Abandonniste', en: 'Churned' },
};

const sessionTaxonomyCache = new Map<string, SessionTaxonomy>();

function dimensionKey(
  dimension: TaxonomyDimension,
): keyof Omit<SessionTaxonomy, 'sessionId'> {
  switch (dimension) {
    case 'IMPLANTATION':
      return 'implantation';
    case 'ACTIVITY_CATEGORY':
      return 'activityCategory';
    case 'ACTIVITY_DOMAIN':
      return 'activityDomain';
    default:
      throw new Error(`Dimension taxonomy inconnue : ${String(dimension)}`);
  }
}

function buildLabelMap(
  terms: Array<{
    dimension: TaxonomyDimension;
    code: string;
    labelFr: string;
    labelEn: string;
  }>,
): Omit<SessionTaxonomy, 'sessionId'> {
  const implantation: Record<string, TaxonomyLabels | null> = {
    '(blank)': null,
  };
  const activityCategory: Record<string, TaxonomyLabels | null> = {
    '(blank)': null,
  };
  const activityDomain: Record<string, TaxonomyLabels | null> = {
    '(blank)': null,
  };

  for (const term of terms) {
    const labels: TaxonomyLabels = {
      code: term.code,
      fr: term.labelFr,
      en: term.labelEn,
    };
    const bucket = dimensionKey(term.dimension);
    if (bucket === 'implantation') {
      implantation[term.labelFr] = labels;
    } else if (bucket === 'activityCategory') {
      activityCategory[term.labelFr] = labels;
    } else {
      activityDomain[term.labelFr] = labels;
    }
  }

  return { implantation, activityCategory, activityDomain };
}

/** Charge la taxonomie exposant d'une session depuis `taxonomy_term`. */
export async function loadSessionTaxonomy(
  prisma: PrismaClient,
  sessionId: string,
): Promise<SessionTaxonomy> {
  const id = sessionId.trim();
  const cached = sessionTaxonomyCache.get(id);
  if (cached) {
    return cached;
  }

  const terms = await prisma.taxonomyTerm.findMany({
    where: { sessionId: id, isActive: true },
    select: {
      dimension: true,
      code: true,
      labelFr: true,
      labelEn: true,
    },
    orderBy: [{ dimension: 'asc' }, { sortOrder: 'asc' }],
  });

  const built: SessionTaxonomy = {
    sessionId: id,
    ...buildLabelMap(terms),
  };
  sessionTaxonomyCache.set(id, built);
  return built;
}

export function clearSessionTaxonomyCache(sessionId?: string): void {
  if (sessionId) {
    sessionTaxonomyCache.delete(sessionId.trim());
  } else {
    sessionTaxonomyCache.clear();
  }
}

export function fidelityFromCsv(label: string): ExhibitorFidelity {
  const entry = FIDELITY_BY_LABEL[label];
  if (!entry) {
    throw new Error(`Fidélité CSV inconnue : ${JSON.stringify(label)}`);
  }
  return entry.code as ExhibitorFidelity;
}

function resolveFromMap(
  map: Record<string, TaxonomyLabels | null>,
  label: string,
  dimensionName: string,
  sessionId: string,
): string | null {
  const entry = map[label];
  if (entry === undefined) {
    throw new Error(
      `${dimensionName} inconnu pour la session ${sessionId} : ${JSON.stringify(label)}. ` +
        'Générez la taxonomie via data:provision-session --steps taxonomy.',
    );
  }
  if (entry === null) {
    return null;
  }
  return entry.code;
}

export function implantationFromCsv(
  tax: SessionTaxonomy,
  label: string,
): string | null {
  return resolveFromMap(
    tax.implantation,
    label,
    "Secteur d'implantation",
    tax.sessionId,
  );
}

export function activityCategoryFromCsv(
  tax: SessionTaxonomy,
  label: string,
): string | null {
  return resolveFromMap(
    tax.activityCategory,
    label,
    "Domaine d'activité catégorie",
    tax.sessionId,
  );
}

export function activityDomainFromCsv(
  tax: SessionTaxonomy,
  label: string,
): string | null {
  return resolveFromMap(
    tax.activityDomain,
    label,
    "Domaine d'activité",
    tax.sessionId,
  );
}

function labelsForCode(
  map: Record<string, TaxonomyLabels | null>,
  code: string,
): { fr: string; en: string } {
  for (const v of Object.values(map)) {
    if (v && v.code === code) {
      return { fr: v.fr, en: v.en };
    }
  }
  return { fr: code, en: code };
}

function labelsForFidelity(code: ExhibitorFidelity): {
  fr: string;
  en: string;
} {
  const hit = Object.values(FIDELITY_BY_LABEL).find((e) => e.code === code);
  if (!hit) {
    return { fr: code, en: code };
  }
  return { fr: hit.fr, en: hit.en };
}

/** Libellés pays (code ISO + noms FR/EN) pour la recherche plein texte. */
export function countrySearchTerms(
  country: string | null | undefined,
  affiliatedCountry: string | null | undefined,
): string[] {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const raw of [affiliatedCountry, country]) {
    if (!raw) {
      continue;
    }
    const code = raw.trim().toUpperCase();
    if (code.length !== 2 || seen.has(code)) {
      continue;
    }
    seen.add(code);
    parts.push(code);
    for (const locale of ['fr', 'en'] as const) {
      try {
        const name = new Intl.DisplayNames([locale], { type: 'region' }).of(
          code,
        );
        if (name) {
          parts.push(name);
        }
      } catch {
        /* locale indisponible */
      }
    }
  }
  return parts;
}

/** Texte brut pour `to_tsvector('simple', …)` — carte d'identité (FR+EN) + entreprise + commercial + pays. */
export function buildExhibitorSearchPlainText(
  tax: SessionTaxonomy,
  input: {
    companyName: string;
    salesRepName: string | null;
    salesRepEmail?: string | null;
    fidelity: ExhibitorFidelity;
    implantationSectors: string[];
    activityCategory: string | null;
    activityDomain: string | null;
    country?: string | null;
    affiliatedCountry?: string | null;
    contactFirstName?: string | null;
    contactLastName?: string | null;
    contactEmail?: string | null;
    contactJobTitle?: string | null;
  },
): string {
  const parts: string[] = [input.companyName];
  if (input.salesRepName) {
    parts.push(input.salesRepName);
  }
  if (input.salesRepEmail) {
    parts.push(input.salesRepEmail);
  }
  if (input.contactFirstName) {
    parts.push(input.contactFirstName);
  }
  if (input.contactLastName) {
    parts.push(input.contactLastName);
  }
  if (input.contactEmail) {
    parts.push(input.contactEmail);
  }
  if (input.contactJobTitle) {
    parts.push(input.contactJobTitle);
  }
  parts.push(...countrySearchTerms(input.country, input.affiliatedCountry));
  const f = labelsForFidelity(input.fidelity);
  parts.push(f.fr, f.en);
  for (const s of input.implantationSectors) {
    const l = labelsForCode(tax.implantation, s);
    parts.push(l.fr, l.en);
  }
  if (input.activityCategory) {
    const l = labelsForCode(tax.activityCategory, input.activityCategory);
    parts.push(l.fr, l.en);
  }
  if (input.activityDomain) {
    const l = labelsForCode(tax.activityDomain, input.activityDomain);
    parts.push(l.fr, l.en);
  }
  return parts.join(' ');
}

export function labelsForTaxonomyCode(
  tax: SessionTaxonomy,
  dimension: TaxonomyDimension,
  code: string,
  locale: 'fr' | 'en',
): string {
  const key = dimensionKey(dimension);
  const map = tax[key];
  const labels = labelsForCode(map, code);
  return locale === 'en' ? labels.en : labels.fr;
}

export { FIDELITY_BY_LABEL };
