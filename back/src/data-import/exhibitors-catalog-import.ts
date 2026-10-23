import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { ExhibitorFidelity } from '@prisma/client';
import type { ExhibitorCsvRow } from './exhibitor-csv-row.schema';
import type { ImportReport } from '../lib/import-report';
import {
  activityCategoryFromCsv,
  activityDomainFromCsv,
  fidelityFromCsv,
  implantationFromCsv,
  loadSessionTaxonomy,
  type SessionTaxonomy,
} from '../lib/exhibitor-taxonomy';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { refreshExhibitorSearchDocument } from '../lib/exhibitor-search-document';
import { scopedExhibitorId } from './exhibitors-cible-import';
import {
  normalizeSalesRepEmail,
  salespersonDisplayNameFromEmail,
  upsertSalespeopleByEmail,
} from '../lib/salesperson-upsert';

function parseUsDate(raw: string): Date | null {
  const t = raw.trim();
  if (!t) {
    return null;
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (!m) {
    return null;
  }
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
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

type ParsedRow = {
  rowIndex: number;
  id: string;
  companyName: string;
  fidelity: ExhibitorFidelity;
  salesRepEmail: string | null;
  salesRepName: string | null;
  registrationDate: Date | null;
  implantation: string | null;
  activityCategory: string | null;
  activityDomain: string | null;
};

function parseRow(
  tax: SessionTaxonomy,
  row: ExhibitorCsvRow,
  rowIndex: number,
): ParsedRow {
  const id = row['Id unique SF du compte'].trim();
  if (!id) {
    throw new Error('Id unique SF du compte vide');
  }
  const companyName = row.Compte.trim();
  if (!companyName) {
    throw new Error('Compte vide');
  }
  const fidelity = fidelityFromCsv(row['Fidélité'].trim());
  const emailRaw = row['Email du commercial'].trim();
  const nameRaw = row['Nom du commercial'].trim();
  const reg = parseUsDate(row['Date inscription']);
  if (row['Date inscription'].trim() && !reg) {
    throw new Error(`Date inscription invalide : ${row['Date inscription']}`);
  }
  const impLabel = row["Secteur d'implantation client"].trim();
  const implantation = implantationFromCsv(tax, impLabel || '(blank)');
  const catLabel = row["Domaine d'activité catégorie"].trim();
  const domLabel = row["Domaine d'activité"].trim();
  const activityCategory = activityCategoryFromCsv(tax, catLabel || '(blank)');
  const activityDomain = activityDomainFromCsv(tax, domLabel || '(blank)');
  return {
    rowIndex,
    id,
    companyName,
    fidelity,
    salesRepEmail: emailRaw || null,
    salesRepName: nameRaw || null,
    registrationDate: reg,
    implantation,
    activityCategory,
    activityDomain,
  };
}

type MergedExhibitor = {
  id: string;
  companyName: string;
  fidelity: ExhibitorFidelity;
  salesRepEmail: string | null;
  salesRepName: string | null;
  registrationDate: Date | null;
  implantationSectors: string[];
  activityCategory: string | null;
  activityDomain: string | null;
};

function mergeRows(rows: ParsedRow[]): MergedExhibitor {
  if (rows.length === 0) {
    throw new Error('mergeRows: aucune ligne');
  }
  const companyNames = [...new Set(rows.map((r) => r.companyName))];
  const companyName =
    companyNames.length === 1
      ? companyNames[0]
      : companyNames.sort((a, b) => b.length - a.length)[0];

  const sectorSet = new Set<string>();
  for (const r of rows) {
    if (r.implantation) {
      sectorSet.add(r.implantation);
    }
  }
  const implantationSectors = [...sectorSet].sort((a, b) => a.localeCompare(b));

  const withTs = rows
    .map((r) => ({
      r,
      ts: r.registrationDate?.getTime() ?? 0,
    }))
    .sort((a, b) => b.ts - a.ts);
  const latest = withTs[0].r;

  const fidelity = latest.fidelity;
  const salesRepEmail = latest.salesRepEmail;
  const salesRepName = latest.salesRepName;
  let registrationDate: Date | null = null;
  for (const r of rows) {
    if (!r.registrationDate) {
      continue;
    }
    if (!registrationDate || r.registrationDate > registrationDate) {
      registrationDate = r.registrationDate;
    }
  }

  let activityCategory = latest.activityCategory;
  let activityDomain = latest.activityDomain;
  for (const { r } of withTs) {
    if (r.activityCategory) {
      activityCategory = r.activityCategory;
      break;
    }
  }
  for (const { r } of withTs) {
    if (r.activityDomain) {
      activityDomain = r.activityDomain;
      break;
    }
  }

  return {
    id: rows[0].id,
    companyName,
    fidelity,
    salesRepEmail,
    salesRepName,
    registrationDate,
    implantationSectors,
    activityCategory,
    activityDomain,
  };
}

function buildSalespersonDisplayNameByEmail(
  merged: MergedExhibitor[],
): Map<string, string> {
  const best = new Map<string, { name: string; ts: number }>();
  for (const m of merged) {
    const email = normalizeSalesRepEmail(m.salesRepEmail);
    if (!email) {
      continue;
    }
    const ts = m.registrationDate?.getTime() ?? 0;
    const name = (m.salesRepName ?? '').trim();
    const cur = best.get(email);
    if (!cur || ts >= cur.ts) {
      best.set(email, { name, ts });
    }
  }
  const out = new Map<string, string>();
  for (const [email, { name }] of best) {
    out.set(email, salespersonDisplayNameFromEmail(email, name));
  }
  return out;
}

export async function importExhibitorsCatalog(
  prisma: PrismaClient,
  rows: ExhibitorCsvRow[],
  dryRun: boolean,
  report: ImportReport,
  fileLabel: string,
  sessionId = defaultSessionIdFromEnv(),
): Promise<number> {
  const tax = await loadSessionTaxonomy(prisma, sessionId);
  const parsed: ParsedRow[] = [];
  rows.forEach((row, i) => {
    try {
      parsed.push(parseRow(tax, row, i + 2));
    } catch (e) {
      report.recordError({
        file: fileLabel,
        row: i + 2,
        reason: (e as Error).message,
        data: row,
      });
    }
  });

  const byId = new Map<string, ParsedRow[]>();
  for (const p of parsed) {
    const list = byId.get(p.id) ?? [];
    list.push(p);
    byId.set(p.id, list);
  }

  const merged = [...byId.values()].map(mergeRows);
  console.log(
    `Import exposants : ${merged.length} comptes (${parsed.length}/${rows.length} lignes CSV parsées).`,
  );

  const nameByEmail = buildSalespersonDisplayNameByEmail(merged);
  console.log(
    `Commerciaux distincts (email) : ${nameByEmail.size} (liés aux comptes exposants).`,
  );

  if (dryRun) {
    merged.forEach(() => report.recordOk(fileLabel));
    console.log(`[dry-run] ${merged.length} exposants (pas d'écriture DB)`);
    return merged.length;
  }

  const salespersonIdByEmail = await upsertSalespeopleByEmail(
    prisma,
    [...nameByEmail.entries()].map(([email, name]) => ({ email, name })),
  );

  for (const m of merged) {
    const emailKey = normalizeSalesRepEmail(m.salesRepEmail);
    const salespersonId = emailKey
      ? (salespersonIdByEmail.get(emailKey) ?? null)
      : null;

    // Upsert sur la clé métier (sessionId, sfAccountId), pas sur le PK global (cf. cible import).
    // `m.id` est ici la clé naturelle legacy Klipso (`C00…`) de liste_exposants.
    const upserted = await prisma.exhibitor.upsert({
      where: { sessionId_sfAccountId: { sessionId, sfAccountId: m.id } },
      create: {
        id: scopedExhibitorId(sessionId, m.id),
        sessionId,
        sfAccountId: m.id,
        companyName: m.companyName,
        fidelity: m.fidelity,
        salesRepEmail: m.salesRepEmail,
        salesRepName: m.salesRepName,
        salespersonId,
        registrationDate: m.registrationDate,
        implantationSectors: m.implantationSectors,
        activityCategory: m.activityCategory,
        activityDomain: m.activityDomain,
      },
      update: {
        companyName: m.companyName,
        fidelity: m.fidelity,
        salesRepEmail: m.salesRepEmail,
        salesRepName: m.salesRepName,
        salespersonId,
        registrationDate: m.registrationDate,
        implantationSectors: m.implantationSectors,
        activityCategory: m.activityCategory,
        activityDomain: m.activityDomain,
      },
    });
    await refreshExhibitorSearchDocument(prisma, upserted.id);
    report.recordOk(fileLabel);
  }
  console.log(`OK : ${merged.length} exposants importés / mis à jour.`);
  return merged.length;
}

export function defaultExhibitorsCsvPath(inputDir: string): string {
  return path.join(inputDir, 'liste_exposants.csv');
}
