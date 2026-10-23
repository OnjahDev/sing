import path from 'node:path';
import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import type { z } from 'zod';
import { Prisma, type PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import type { ImportReport } from '../lib/import-report';
import {
  prioExposantsCsvRowSchema,
  type PrioExposantsCsvRow,
} from './prio-exposants-row.schema';
import { computeSurfaceDelta } from '../graphql-api/exhibitor-prio.helpers';

function readCsvCommaRecords(filePath: string): Record<string, string>[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
}

function toDecimal(raw: string): Prisma.Decimal {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return new Prisma.Decimal(0);
  }
  const n = Number(trimmed.replace(',', '.'));
  if (Number.isNaN(n)) {
    throw new Error(`Decimal invalide : ${raw}`);
  }
  return new Prisma.Decimal(n.toFixed(4));
}

function toYear(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const n = Number(trimmed.replace(',', '.'));
  if (Number.isNaN(n)) {
    return null;
  }
  const year = Math.round(n);
  return year > 0 ? year : null;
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

function sortByIncrementVasDesc(
  rows: PrioExposantsCsvRow[],
): PrioExposantsCsvRow[] {
  return [...rows].sort((a, b) => {
    const ia = Number(a.increment_vas.replace(',', '.'));
    const ib = Number(b.increment_vas.replace(',', '.'));
    if (ib !== ia) {
      return ib - ia;
    }
    return a.Compte.localeCompare(b.Compte, 'fr');
  });
}

/** Une ligne par compte : en cas de doublon CSV, conserve la première après tri (incrément VAS max). */
function dedupeByCompte(
  rows: PrioExposantsCsvRow[],
  fileLabel: string,
): PrioExposantsCsvRow[] {
  const seen = new Set<string>();
  const deduped: PrioExposantsCsvRow[] = [];
  let skipped = 0;
  for (const row of rows) {
    const key = row.Compte.trim();
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    deduped.push(row);
  }
  if (skipped > 0) {
    console.warn(
      `[warn] prio_exposants : ${skipped} doublon(s) de compte ignoré(s) dans ${fileLabel}.`,
    );
  }
  return deduped;
}

/**
 * Importe le CSV priorités exposants pour la session courante (`COMEXPOSIUM_CURRENT_SESSION`).
 * Le rang est calculé par tri décroissant sur `increment_vas`.
 */
export async function importPrioExposantsFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
  explicitCsvPath?: string,
  sessionId = defaultSessionIdFromEnv(),
): Promise<void> {
  const csvPath =
    explicitCsvPath?.trim() ||
    process.env.COMEXPOSIUM_PRIO_EXPOSANTS_CSV?.trim();
  if (!csvPath) {
    console.warn(
      '[warn] Aucune source de prio exposants (générée par `npm run data:reco` ou COMEXPOSIUM_PRIO_EXPOSANTS_CSV) — prio ignorée.',
    );
    return;
  }
  if (!fs.existsSync(csvPath)) {
    console.warn(`[warn] Fichier prio exposants absent : ${csvPath}`);
    return;
  }

  const fileLabel = path.basename(csvPath);
  const rowsRaw = readCsvCommaRecords(csvPath);
  const valid = validateRows(
    rowsRaw,
    prioExposantsCsvRowSchema,
    fileLabel,
    report,
  );

  if (valid.length === 0) {
    console.warn(
      `[warn] prio_exposants : aucune ligne valide dans ${fileLabel}.`,
    );
    return;
  }

  const sorted = dedupeByCompte(sortByIncrementVasDesc(valid), fileLabel);

  // `deleted: false` exclut les doublons SF marqués « à supprimer » — sinon un homonyme
  // fantôme fait passer un compte réel en « homonyme » et lui fait perdre sa priorisation.
  const exhibitorRows = await prisma.exhibitor.findMany({
    where: { sessionId, deleted: false },
    select: { id: true, companyName: true },
  });
  const idsByCompanyName = new Map<string, string[]>();
  for (const e of exhibitorRows) {
    const name = e.companyName.trim();
    const list = idsByCompanyName.get(name) ?? [];
    list.push(e.id);
    idsByCompanyName.set(name, list);
  }

  type RowCreate = {
    sessionId: string;
    companyName: string;
    exhibitorId: string | null;
    rank: number;
    caHorsVas: Prisma.Decimal;
    caVas: Prisma.Decimal;
    surfaceStandNu: Prisma.Decimal;
    surfaceStandNuPrec: Prisma.Decimal;
    caHorsVasPrec: Prisma.Decimal;
    caVasPrec: Prisma.Decimal;
    anneeParticipationPrec: number | null;
    potentielVas: Prisma.Decimal;
    incrementVas: Prisma.Decimal;
    segmentVas: string | null;
    surfaceDelta: Prisma.Decimal;
  };

  const creates: RowCreate[] = [];
  let homonymErrors = 0;
  sorted.forEach((r, rank) => {
    const companyName = r.Compte.trim();
    const ids = idsByCompanyName.get(companyName);
    let exhibitorId: string | null = null;
    if (!ids?.length) {
      exhibitorId = null;
    } else if (ids.length > 1) {
      homonymErrors += 1;
      report.recordError({
        file: fileLabel,
        row: 0,
        reason: `Plusieurs exposants pour le même compte : ${companyName}`,
        data: { companyName, ids },
      });
    } else {
      exhibitorId = ids[0]!;
    }

    creates.push({
      sessionId,
      companyName,
      exhibitorId,
      rank,
      caHorsVas: toDecimal(r.ca_hors_vas),
      caVas: toDecimal(r.ca_vas),
      surfaceStandNu: toDecimal(r.surface_stand_nu),
      surfaceStandNuPrec: toDecimal(r.surface_stand_nu_prec),
      caHorsVasPrec: toDecimal(r.ca_hors_vas_prec),
      caVasPrec: toDecimal(r.ca_vas_prec),
      anneeParticipationPrec: toYear(r.annee_participation_prec),
      potentielVas: toDecimal(r.potentiel_vas),
      incrementVas: toDecimal(r.increment_vas),
      segmentVas: r.segment_vas?.trim() ? r.segment_vas.trim() : null,
      surfaceDelta: computeSurfaceDelta(
        toDecimal(r.surface_stand_nu),
        toDecimal(r.surface_stand_nu_prec),
      ),
    });
  });

  console.log(
    `Import prio exposants : ${creates.length} ligne(s) pour la session "${sessionId}" (fichier ${fileLabel}).`,
  );
  if (homonymErrors > 0) {
    console.warn(
      `[warn] prio_exposants : ${homonymErrors} compte(s) avec homonymes — exhibitorId non renseigné pour ces lignes.`,
    );
  }

  if (dryRun) {
    console.log(
      `[dry-run] ${creates.length} prio exposants (pas d'écriture DB)`,
    );
    return;
  }

  const CHUNK = 300;
  // Prisma's 5 s default is too short for large sessions (SIA 2027, #39). The
  // delete + chunked inserts must stay atomic, so widen the window instead.
  const PRIO_IMPORT_TX_OPTIONS = { maxWait: 10_000, timeout: 120_000 };
  await prisma.$transaction(async (tx) => {
    await tx.exhibitorPrio.deleteMany({ where: { sessionId } });
    for (let i = 0; i < creates.length; i += CHUNK) {
      const slice = creates.slice(i, i + CHUNK);
      await tx.exhibitorPrio.createMany({
        data: slice.map((c) => ({
          sessionId: c.sessionId,
          companyName: c.companyName,
          exhibitorId: c.exhibitorId,
          rank: c.rank,
          caHorsVas: c.caHorsVas,
          caVas: c.caVas,
          surfaceStandNu: c.surfaceStandNu,
          surfaceStandNuPrec: c.surfaceStandNuPrec,
          caHorsVasPrec: c.caHorsVasPrec,
          caVasPrec: c.caVasPrec,
          anneeParticipationPrec: c.anneeParticipationPrec,
          potentielVas: c.potentielVas,
          incrementVas: c.incrementVas,
          segmentVas: c.segmentVas,
          surfaceDelta: c.surfaceDelta,
        })),
      });
    }
  }, PRIO_IMPORT_TX_OPTIONS);

  report.recordOk(fileLabel);
  console.log(`OK : prio exposants importés pour la session "${sessionId}".`);
}
