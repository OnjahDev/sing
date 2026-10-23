import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import type { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import type { ExhibitorFidelity, ProspectionState } from '@prisma/client';
import type { ImportReport } from '../lib/import-report';
import {
  FIDELITY_BY_LABEL,
  activityCategoryFromCsv,
  activityDomainFromCsv,
  fidelityFromCsv,
  implantationFromCsv,
  loadSessionTaxonomy,
  type SessionTaxonomy,
} from '../lib/exhibitor-taxonomy';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { refreshExhibitorSearchDocument } from '../lib/exhibitor-search-document';
import {
  normalizeSalesRepEmail,
  resolveExhibitorSalesAssignment,
  upsertSalespeopleByEmail,
  type SalespersonEmailEntry,
} from '../lib/salesperson-upsert';
import {
  exposantsCibleCsvRowSchema,
  type ExposantsCibleCsvRow,
} from './exposants-cible-csv-row.schema';

function readCsvRecords(filePath: string): Record<string, string>[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
}

function validateRows<T>(
  rows: Record<string, string>[],
  schema: z.ZodType<T>,
  fileLabel: string,
  report: ImportReport,
): T[] {
  const valid: T[] = [];
  rows.forEach((raw, index) => {
    const result = schema.safeParse(raw);
    if (result.success) {
      valid.push(result.data);
    } else {
      report.recordError({
        file: fileLabel,
        row: index + 2,
        reason: result.error.issues
          .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
          .join('; '),
        data: raw,
      });
    }
  });
  return valid;
}

function parseIsoDate(raw: string): Date | null {
  const t = raw.trim();
  if (!t) {
    return null;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) {
    return null;
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

/** Id compte legacy Klipso/SF export (`C00…`) — distinct des ids Salesforce `001…`. */
export function isLegacyKlipsoExhibitorId(id: string): boolean {
  return /^C\d{5,}/i.test(id.trim());
}

/**
 * PK exposant scopé session (`${sessionId}:${sfAccountId}`) pour les lignes neuves — un même
 * compte SF peut ainsi coexister sur plusieurs éditions (l'unicité métier est portée par
 * `@@unique([sessionId, sfAccountId])`). Les lignes historiques conservent leur id brut via la
 * branche `update` de l'upsert (cf. modèle Product).
 */
export function scopedExhibitorId(
  sessionId: string,
  sfAccountId: string,
): string {
  return `${sessionId}:${sfAccountId}`;
}

/**
 * Rapatrie l'état mutable d'un doublon exposant (`fromId`) vers la ligne cible
 * (`toId`) **avant** de supprimer le doublon, pour ne pas perdre par cascade
 * delete ce que les jobs ne régénèrent pas : statut VAS, tâche SF (sinon la
 * tâche Salesforce est orpheline), briefs, paniers et plans d'action.
 * Les scores / prio sont régénérés à chaque run → laissés au cascade delete.
 *
 * N'est emprunté que pour des doublons résiduels (cas rare) ; la bascule
 * nominale legacy → SF passe par un simple re-key (cf. `reconcileExhibitorIdentity`).
 */
async function foldDuplicateExhibitorInto(
  prisma: PrismaClient,
  fromId: string,
  toId: string,
): Promise<void> {
  const [from, to] = await Promise.all([
    prisma.exhibitor.findUnique({
      where: { id: fromId },
      select: { sfStatus: true },
    }),
    prisma.exhibitor.findUnique({
      where: { id: toId },
      select: { sfStatus: true },
    }),
  ]);
  // Statut VAS : conserve celui de la cible, sinon récupère celui du doublon.
  if (from?.sfStatus && !to?.sfStatus) {
    await prisma.exhibitor.update({
      where: { id: toId },
      data: { sfStatus: from.sfStatus },
    });
  }
  // Tâche SF (1:1) : rapatrie seulement si la cible n'en a pas (sinon doublon
  // de la contrainte unique exhibitorId) — évite d'orpheliner la tâche SF.
  const toTache = await prisma.tacheSF.findUnique({
    where: { exhibitorId: toId },
    select: { id: true },
  });
  if (!toTache) {
    await prisma.tacheSF.updateMany({
      where: { exhibitorId: fromId },
      data: { exhibitorId: toId },
    });
  }
  // Briefs : rapatrie les locales absentes côté cible (unique exhibitorId+locale).
  const toLocales = (
    await prisma.exhibitorBriefSet.findMany({
      where: { exhibitorId: toId },
      select: { locale: true },
    })
  ).map((b) => b.locale);
  await prisma.exhibitorBriefSet.updateMany({
    where: { exhibitorId: fromId, locale: { notIn: toLocales } },
    data: { exhibitorId: toId },
  });
  // Paniers : rapatrie ceux dont le couple (commercial, exposant) est libre.
  const toCartSalespeople = (
    await prisma.recommendationCart.findMany({
      where: { exhibitorId: toId },
      select: { salespersonId: true },
    })
  ).map((c) => c.salespersonId);
  await prisma.recommendationCart.updateMany({
    where: { exhibitorId: fromId, salespersonId: { notIn: toCartSalespeople } },
    data: { exhibitorId: toId },
  });
  // Plans d'action : pas de contrainte d'unicité → rapatrie tout.
  await prisma.commercialActionPlan.updateMany({
    where: { exhibitorId: fromId },
    data: { exhibitorId: toId },
  });
  await prisma.exhibitor.delete({ where: { id: fromId } });
}

/** Projection minimale d'un exposant de la session, utilisée par la réconciliation. */
type ExhibitorIdentity = { id: string; sfAccountId: string };

/**
 * Charge **une seule fois** les exposants de la session, groupés par `companyName` (valeur
 * stockée, égalité exacte comme l'ancien `where: { companyName }`). Évite une requête non
 * indexée par compte (seq scan de `expo_exhibitor` × ~35 000 comptes sur les gros salons).
 * Scopé session : un homonyme d'un autre salon n'est jamais chargé.
 */
async function loadSessionExhibitorsByName(
  prisma: PrismaClient,
  sessionId: string,
): Promise<Map<string, ExhibitorIdentity[]>> {
  const rows = await prisma.exhibitor.findMany({
    where: { sessionId },
    select: { id: true, sfAccountId: true, companyName: true },
  });
  const byName = new Map<string, ExhibitorIdentity[]>();
  for (const { id, sfAccountId, companyName } of rows) {
    const group = byName.get(companyName) ?? [];
    group.push({ id, sfAccountId });
    byName.set(companyName, group);
  }
  return byName;
}

/**
 * Aligne l'identité d'un exposant déjà présent sur le compte SF d'exposants_cible
 * **sans le recréer**. Le même compte a pu être importé auparavant sous une clé naturelle
 * legacy Klipso (`C00…`, liste_exposants) ; on re-clé alors la ligne existante vers la clé
 * SF (`sfAccountId = 001…`) et l'id scopé session. Toutes les relations (briefs, tâche SF,
 * paniers, plans, scores, prio) suivent via les FK `ON UPDATE CASCADE`, ce qui préserve
 * l'état mutable — au lieu de le perdre via l'ancien delete + create (cascade delete).
 *
 * Ne touche que des lignes à clé **legacy** : on ne fusionne jamais deux comptes SF
 * distincts qui partageraient un nom. Retourne le nombre de lignes re-clées/fusionnées.
 *
 * `byName` (cf. `loadSessionExhibitorsByName`) est tenu à jour en place après chaque
 * re-key / fusion, pour qu'un compte homonyme traité ensuite voie l'état réel de la base.
 */
async function reconcileExhibitorIdentity(
  prisma: PrismaClient,
  byName: Map<string, ExhibitorIdentity[]>,
  companyName: string,
  sfAccountId: string,
  sessionId: string,
): Promise<number> {
  const name = companyName.trim();
  if (!name) {
    return 0;
  }
  const sameName = byName.get(name);
  if (!sameName) {
    return 0;
  }
  // Lignes legacy (clé naturelle Klipso `C00…`) distinctes du compte SF cible.
  const legacy = sameName.filter(
    (e) =>
      e.sfAccountId !== sfAccountId && isLegacyKlipsoExhibitorId(e.sfAccountId),
  );
  if (legacy.length === 0) {
    return 0;
  }
  const target = sameName.find((e) => e.sfAccountId === sfAccountId);
  // Retire du groupe une ligne fusionnée (supprimée en base).
  const drop = (dup: ExhibitorIdentity) =>
    sameName.splice(sameName.indexOf(dup), 1);
  let changed = 0;
  if (!target) {
    // Re-clé une ligne legacy vers la clé naturelle SF (et l'id scopé) : les enfants
    // suivent (ON UPDATE CASCADE), puis l'upsert composite tombera sur `update`.
    const [primary, ...extra] = legacy;
    const scopedId = scopedExhibitorId(sessionId, sfAccountId);
    await prisma.exhibitor.update({
      where: { id: primary.id },
      data: { id: scopedId, sfAccountId },
    });
    primary.id = scopedId;
    primary.sfAccountId = sfAccountId;
    changed += 1;
    for (const dup of extra) {
      await foldDuplicateExhibitorInto(prisma, dup.id, scopedId);
      drop(dup);
      changed += 1;
    }
  } else {
    // La cible SF existe déjà : fusionne les doublons legacy dedans.
    for (const dup of legacy) {
      await foldDuplicateExhibitorInto(prisma, dup.id, target.id);
      drop(dup);
      changed += 1;
    }
  }
  return changed;
}

/**
 * Bascule legacy (`C00…`) → id SF (`001…`) pour tous les comptes importés, avec un seul
 * chargement des exposants de la session. Retourne le nombre de lignes re-clées/fusionnées.
 */
export async function reconcileExhibitorIdentities(
  prisma: PrismaClient,
  accounts: ReadonlyArray<{ companyName: string; sfAccountId: string }>,
  sessionId: string,
): Promise<number> {
  const byName = await loadSessionExhibitorsByName(prisma, sessionId);
  let reconciled = 0;
  for (const { companyName, sfAccountId } of accounts) {
    reconciled += await reconcileExhibitorIdentity(
      prisma,
      byName,
      companyName,
      sfAccountId,
      sessionId,
    );
  }
  return reconciled;
}

function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalInt(value: string | undefined): number | null {
  const trimmed = (value ?? '').trim();
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number.parseInt(trimmed, 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Surface demandée (m²) → chaîne décimale normalisée (point décimal) pour Prisma `Decimal`,
 * ou null si vide/illisible. Tolère le séparateur décimal français (virgule).
 */
function parseOptionalDecimal(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim().replace(',', '.');
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number.parseFloat(trimmed);
  return Number.isFinite(n) ? String(n) : null;
}

/** Diacritique-insensible, minuscule, espaces compactés — pour matcher les libellés SF. */
function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Libellés SF `Etat de prospection` (courant) → enum `ProspectionState`. */
const PROSPECTION_STATE_BY_LABEL: Record<string, ProspectionState> = {
  'non contacte': 'NOT_CONTACTED',
  'contacte sans reponse': 'CONTACTED_NO_RESPONSE',
  'contacte sans decision': 'CONTACTED_NO_DECISION',
  interet: 'INTEREST',
  intention: 'INTENTION',
  option: 'OPTION',
  "liste d'attente": 'WAITLIST',
  'inscrit enregistre': 'INSCRIT_ENREGISTRE',
};

/**
 * État de prospection courant depuis le libellé SF brut, ou null si vide/inconnu
 * (dégradation gracieuse : un libellé non répertorié ne casse pas l'import).
 */
export function prospectionStateFromCsv(
  value: string | undefined,
): ProspectionState | null {
  const key = normalizeLabel(value ?? '');
  if (key.length === 0) {
    return null;
  }
  return PROSPECTION_STATE_BY_LABEL[key] ?? null;
}

/** Repli historique : fidélité grossière dérivée de l'historique de prospection lake. */
export function fidelityFromProspectionHistorique(
  label: string,
): ExhibitorFidelity {
  const t = label.trim();
  if (t === 'A déjà été inscrit') {
    return 'LOYAL_FORMER_EXHIBITOR';
  }
  return 'NEW';
}

/**
 * Fidélité d'une ligne `exposants_cible` : la colonne `Fidélité` (statut réel de
 * l'édition courante, produite par vas_recommender) est prioritaire ; à défaut
 * (générations antérieures ou compte sans vente courante) on retombe sur la
 * dérivation grossière depuis `Etat de prospection histirique`.
 */
export function fidelityFromCibleRow(
  row: ExposantsCibleCsvRow,
): ExhibitorFidelity {
  const label = (row['Fidélité'] ?? '').trim();
  if (label && label in FIDELITY_BY_LABEL) {
    return fidelityFromCsv(label);
  }
  return fidelityFromProspectionHistorique(
    row['Etat de prospection histirique'],
  );
}

type ParsedCibleRow = {
  rowIndex: number;
  sfAccountId: string;
  companyName: string;
  fidelity: ExhibitorFidelity;
  salesRepEmail: string | null;
  salesRepName: string | null;
  registrationDate: Date | null;
  implantation: ReturnType<typeof implantationFromCsv>;
  activityCategory: ReturnType<typeof activityCategoryFromCsv>;
  activityDomain: ReturnType<typeof activityDomainFromCsv>;
  country: string | null;
  affiliatedCountry: string | null;
  contactFirstName: string | null;
  contactLastName: string | null;
  contactEmail: string | null;
  contactJobTitle: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
  ownerSfUserId: string | null;
  secondaryEmail: string | null;
  sfOpportunityId: string | null;
  calypsoDossierId: string | null;
  klipsoSocieteId: string | null;
  klipsoIndividuId: string | null;
  nbEditions: number | null;
  prospectionState: ProspectionState | null;
  requestedSurfaceSqm: string | null;
};

function parseCibleRow(
  tax: SessionTaxonomy,
  row: ExposantsCibleCsvRow,
  rowIndex: number,
): ParsedCibleRow {
  const companyName = row.Compte.trim();
  if (!companyName) {
    throw new Error('Compte vide');
  }
  const reg = parseIsoDate(row['Date de création opp']);
  if (row['Date de création opp'].trim() && !reg) {
    throw new Error(
      `Date de création opp invalide : ${row['Date de création opp']}`,
    );
  }
  const emailRaw = row['Email commercial'].trim();
  const nameRaw = row['Nom commercial'].trim();
  return {
    rowIndex,
    sfAccountId: row['ID SF compte'].trim(),
    companyName,
    fidelity: fidelityFromCibleRow(row),
    salesRepEmail: emailRaw || null,
    salesRepName: nameRaw || null,
    registrationDate: reg,
    implantation: implantationFromCsv(
      tax,
      row["Secteur d'implantation client"].trim() || '(blank)',
    ),
    activityCategory: activityCategoryFromCsv(
      tax,
      row["Domaine d'activité catégorie"].trim() || '(blank)',
    ),
    activityDomain: activityDomainFromCsv(
      tax,
      row["Domaine d'activité"].trim() || '(blank)',
    ),
    country: normalizeOptional(row['Compte pays']),
    affiliatedCountry: normalizeOptional(row['Compte pays affilié']),
    contactFirstName: normalizeOptional(row['Contact prénom']),
    contactLastName: normalizeOptional(row['Contact nom']),
    contactEmail: normalizeOptional(row['Contact email']),
    contactJobTitle: normalizeOptional(row['Contact fonction']),
    ownerEmail: normalizeOptional(row['Email commercial']),
    ownerName: normalizeOptional(row['Nom commercial']),
    ownerSfUserId: normalizeOptional(row['ID SF commercial']),
    secondaryEmail: normalizeOptional(row['Email commercial secondaire']),
    sfOpportunityId: normalizeOptional(row['ID SF opportunite']),
    calypsoDossierId: normalizeOptional(
      row['Identifiant dossier Calypso'] ?? '',
    ),
    klipsoSocieteId: normalizeOptional(row['Id société Klipso'] ?? ''),
    klipsoIndividuId: normalizeOptional(
      row['Id contact participation Klipso'] ?? '',
    ),
    nbEditions: parseOptionalInt(row['Nb éditions']),
    prospectionState: prospectionStateFromCsv(row['Etat de prospection']),
    requestedSurfaceSqm: parseOptionalDecimal(row.surface_demandee),
  };
}

type MergedCibleExhibitor = {
  sfAccountId: string;
  companyName: string;
  fidelity: ExhibitorFidelity;
  salesRepEmail: string | null;
  salesRepName: string | null;
  registrationDate: Date | null;
  implantationSectors: NonNullable<ParsedCibleRow['implantation']>[];
  activityCategory: ParsedCibleRow['activityCategory'];
  activityDomain: ParsedCibleRow['activityDomain'];
  country: string | null;
  affiliatedCountry: string | null;
  contactFirstName: string | null;
  contactLastName: string | null;
  contactEmail: string | null;
  contactJobTitle: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
  ownerSfUserId: string | null;
  secondaryEmail: string | null;
  sfOpportunityId: string | null;
  calypsoDossierId: string | null;
  klipsoSocieteId: string | null;
  klipsoIndividuId: string | null;
  nbEditions: number | null;
  prospectionState: ProspectionState | null;
  requestedSurfaceSqm: string | null;
};

function mergeCibleRows(rows: ParsedCibleRow[]): MergedCibleExhibitor {
  const companyNames = [...new Set(rows.map((r) => r.companyName))];
  const companyName =
    companyNames.length === 1
      ? companyNames[0]
      : companyNames.sort((a, b) => b.length - a.length)[0];

  const sectorSet = new Set<NonNullable<ParsedCibleRow['implantation']>>();
  for (const r of rows) {
    if (r.implantation) {
      sectorSet.add(r.implantation);
    }
  }

  const withTs = rows
    .map((r) => ({ r, ts: r.registrationDate?.getTime() ?? 0 }))
    .sort((a, b) => b.ts - a.ts);
  const latest = withTs[0].r;

  return {
    sfAccountId: rows[0].sfAccountId,
    companyName,
    fidelity: latest.fidelity,
    salesRepEmail: latest.salesRepEmail,
    salesRepName: latest.salesRepName,
    registrationDate: withTs.reduce<Date | null>((max, { r }) => {
      if (!r.registrationDate) {
        return max;
      }
      return !max || r.registrationDate > max ? r.registrationDate : max;
    }, null),
    implantationSectors: [...sectorSet].sort((a, b) => a.localeCompare(b)),
    activityCategory: latest.activityCategory,
    activityDomain: latest.activityDomain,
    country: latest.country,
    affiliatedCountry: latest.affiliatedCountry,
    contactFirstName: latest.contactFirstName,
    contactLastName: latest.contactLastName,
    contactEmail: latest.contactEmail,
    contactJobTitle: latest.contactJobTitle,
    ownerEmail: latest.ownerEmail,
    ownerName: latest.ownerName,
    ownerSfUserId: latest.ownerSfUserId,
    secondaryEmail: latest.secondaryEmail,
    sfOpportunityId: latest.sfOpportunityId,
    calypsoDossierId: latest.calypsoDossierId,
    klipsoSocieteId: latest.klipsoSocieteId,
    klipsoIndividuId: latest.klipsoIndividuId,
    nbEditions: latest.nbEditions,
    prospectionState: latest.prospectionState,
    requestedSurfaceSqm: latest.requestedSurfaceSqm,
  };
}

function collectSalespersonEntries(
  merged: MergedCibleExhibitor[],
): SalespersonEmailEntry[] {
  const entries: SalespersonEmailEntry[] = [];
  for (const m of merged) {
    const ownerEmail = normalizeSalesRepEmail(m.ownerEmail);
    if (ownerEmail) {
      entries.push({ email: ownerEmail, name: m.ownerName ?? '' });
    }
    const secondaryEmail = normalizeSalesRepEmail(m.secondaryEmail);
    if (secondaryEmail) {
      entries.push({ email: secondaryEmail, name: '' });
    }
  }
  return entries;
}

/**
 * Chemin `exposants_cible.csv` pour une génération moteur :
 * `<processed>/../interim/exposants_cible.csv`.
 */
export function resolveGeneratedExhibitorsCsvPath(
  processedDir: string,
): string {
  return path.join(processedDir, '..', 'interim', 'exposants_cible.csv');
}

/** Chemin `comptes_a_supprimer.csv` — sibling de `exposants_cible.csv` (même dossier `interim/`). */
export function resolveDeletedAccountsCsvPath(
  exposantsCibleCsvPath: string,
): string {
  return path.join(
    path.dirname(exposantsCibleCsvPath),
    'comptes_a_supprimer.csv',
  );
}

type ExhibitorUpdateManyClient = {
  exhibitor: {
    updateMany: (args: {
      where: {
        sessionId: string;
        sfAccountId: { in: string[] };
        deleted: boolean;
      };
      data: { deleted: boolean };
    }) => Promise<{ count: number }>;
  };
};

/**
 * Soft-delete les exposants déjà en base dont le compte/contact SF est désormais marqué
 * « à supprimer » (`vas_recommender/extract.py` exporte leurs `ID SF compte` dans
 * `comptes_a_supprimer.csv`). Ne touche que des lignes déjà présentes (jamais de create) et
 * préserve panier/tâche SF/briefs — l'exhibitor redevient visible (`deleted=false`) dès qu'il
 * réapparaît dans un import normal (cf. upsert ci-dessus). Fichier absent toléré (génération
 * antérieure à cette fonctionnalité).
 */
export async function softDeleteFlaggedExhibitors(
  prisma: ExhibitorUpdateManyClient,
  csvPath: string,
  sessionId: string,
): Promise<number> {
  if (!fs.existsSync(csvPath)) {
    return 0;
  }
  const ids = readCsvRecords(csvPath)
    .map((row) => (row['ID SF compte'] ?? '').trim())
    .filter((id) => id.length > 0);
  if (ids.length === 0) {
    return 0;
  }
  const result = await prisma.exhibitor.updateMany({
    where: { sessionId, sfAccountId: { in: ids }, deleted: false },
    data: { deleted: true },
  });
  return result.count;
}

/**
 * Importe les exposants cible depuis la génération vas_recommender (`exposants_cible.csv`).
 * Aligné sur le périmètre des recommandations (mêmes comptes « Inscrit enregistré »).
 */
export async function importExhibitorsCibleFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
  csvPath: string,
  sessionId = defaultSessionIdFromEnv(),
): Promise<number> {
  const resolved = csvPath.trim();
  if (!resolved) {
    throw new Error('Chemin exposants_cible vide.');
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Fichier exposants_cible absent : ${resolved}`);
  }

  const fileLabel = path.basename(resolved);
  const rowsRaw = readCsvRecords(resolved);
  const valid = validateRows(
    rowsRaw,
    exposantsCibleCsvRowSchema,
    fileLabel,
    report,
  );

  const tax = await loadSessionTaxonomy(prisma, sessionId);
  const parsed: ParsedCibleRow[] = [];
  valid.forEach((row, i) => {
    try {
      parsed.push(parseCibleRow(tax, row, i + 2));
    } catch (e) {
      report.recordError({
        file: fileLabel,
        row: i + 2,
        reason: (e as Error).message,
        data: row,
      });
    }
  });

  const bySfAccountId = new Map<string, ParsedCibleRow[]>();
  for (const p of parsed) {
    const list = bySfAccountId.get(p.sfAccountId) ?? [];
    list.push(p);
    bySfAccountId.set(p.sfAccountId, list);
  }

  const merged = [...bySfAccountId.values()].map(mergeCibleRows);
  console.log(
    `Import exposants cible : ${merged.length} comptes (${parsed.length}/${rowsRaw.length} lignes CSV parsées).`,
  );

  if (dryRun) {
    merged.forEach(() => report.recordOk(fileLabel));
    console.log(
      `[dry-run] ${merged.length} exposants cible (pas d'écriture DB)`,
    );
    return merged.length;
  }

  const salespersonIdByEmail = await upsertSalespeopleByEmail(
    prisma,
    collectSalespersonEntries(merged),
  );

  // Bascule legacy (`C00…`) → id SF (`001…`) sans recréer : re-key + cascade update,
  // donc briefs / tâche SF / paniers / plans / statut VAS sont préservés.
  const reconciled = await reconcileExhibitorIdentities(
    prisma,
    merged,
    sessionId,
  );
  if (reconciled > 0) {
    console.log(
      `Import exposants cible : ${reconciled} exposant(s) re-clé(s) depuis un id legacy ` +
        `(briefs, tâche SF, paniers et plans préservés).`,
    );
  }

  for (const m of merged) {
    const assignment = resolveExhibitorSalesAssignment({
      ownerEmail: m.ownerEmail,
      ownerName: m.ownerName,
      ownerSfUserId: m.ownerSfUserId,
      secondaryEmail: m.secondaryEmail,
      salespersonIdByEmail,
    });

    // Upsert sur la clé métier (sessionId, sfAccountId), pas sur le PK global : un compte déjà
    // présent dans CETTE session conserve son id (branche `update`) ; un compte neuf — même s'il
    // existe déjà sous une AUTRE édition — est créé avec un id scopé session (branche `create`).
    const upserted = await prisma.exhibitor.upsert({
      where: {
        sessionId_sfAccountId: { sessionId, sfAccountId: m.sfAccountId },
      },
      create: {
        id: scopedExhibitorId(sessionId, m.sfAccountId),
        sessionId,
        sfAccountId: m.sfAccountId,
        companyName: m.companyName,
        fidelity: m.fidelity,
        salesRepEmail: m.salesRepEmail,
        salesRepName: m.salesRepName,
        salespersonId: assignment.salespersonId,
        secondarySalespersonId: assignment.secondarySalespersonId,
        opportunityOwnerEmail: assignment.opportunityOwnerEmail,
        opportunityOwnerName: assignment.opportunityOwnerName,
        opportunityOwnerSfUserId: assignment.opportunityOwnerSfUserId,
        managedByAgency: assignment.managedByAgency,
        registrationDate: m.registrationDate,
        implantationSectors: m.implantationSectors,
        activityCategory: m.activityCategory,
        activityDomain: m.activityDomain,
        country: m.country,
        affiliatedCountry: m.affiliatedCountry,
        contactFirstName: m.contactFirstName,
        contactLastName: m.contactLastName,
        contactEmail: m.contactEmail,
        contactJobTitle: m.contactJobTitle,
        sfOpportunityId: m.sfOpportunityId,
        calypsoDossierId: m.calypsoDossierId,
        klipsoSocieteId: m.klipsoSocieteId,
        klipsoIndividuId: m.klipsoIndividuId,
        nbEditions: m.nbEditions,
        prospectionState: m.prospectionState,
        requestedSurfaceSqm: m.requestedSurfaceSqm,
        // Réimporté normalement → jamais marqué à supprimer côté SF cette fois (auto-réhabilitation).
        deleted: false,
      },
      update: {
        companyName: m.companyName,
        fidelity: m.fidelity,
        salesRepEmail: m.salesRepEmail,
        salesRepName: m.salesRepName,
        salespersonId: assignment.salespersonId,
        secondarySalespersonId: assignment.secondarySalespersonId,
        opportunityOwnerEmail: assignment.opportunityOwnerEmail,
        opportunityOwnerName: assignment.opportunityOwnerName,
        opportunityOwnerSfUserId: assignment.opportunityOwnerSfUserId,
        managedByAgency: assignment.managedByAgency,
        registrationDate: m.registrationDate,
        implantationSectors: m.implantationSectors,
        activityCategory: m.activityCategory,
        activityDomain: m.activityDomain,
        country: m.country,
        affiliatedCountry: m.affiliatedCountry,
        contactFirstName: m.contactFirstName,
        contactLastName: m.contactLastName,
        contactEmail: m.contactEmail,
        contactJobTitle: m.contactJobTitle,
        sfOpportunityId: m.sfOpportunityId,
        calypsoDossierId: m.calypsoDossierId,
        klipsoSocieteId: m.klipsoSocieteId,
        klipsoIndividuId: m.klipsoIndividuId,
        nbEditions: m.nbEditions,
        prospectionState: m.prospectionState,
        requestedSurfaceSqm: m.requestedSurfaceSqm,
        deleted: false,
      },
    });
    await refreshExhibitorSearchDocument(prisma, upserted.id);
    report.recordOk(fileLabel);
  }

  console.log(`OK : ${merged.length} exposants cible importés / mis à jour.`);

  const deletedCount = await softDeleteFlaggedExhibitors(
    prisma,
    resolveDeletedAccountsCsvPath(resolved),
    sessionId,
  );
  if (deletedCount > 0) {
    console.log(
      `Soft delete : ${deletedCount} exposant(s) déjà en base marqué(s) « à supprimer » côté SF ` +
        `(compte ou contact) — briefs/paniers/tâche SF conservés.`,
    );
  }

  return merged.length;
}

/**
 * Importe `exposants_cible.csv` depuis le répertoire `processed/` d'une génération moteur.
 */
export async function importExhibitorsCibleFromGeneration(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
  processedDir: string,
  sessionId = defaultSessionIdFromEnv(),
): Promise<number> {
  const csvPath = resolveGeneratedExhibitorsCsvPath(processedDir);
  return importExhibitorsCibleFromCsv(
    prisma,
    dryRun,
    report,
    csvPath,
    sessionId,
  );
}
