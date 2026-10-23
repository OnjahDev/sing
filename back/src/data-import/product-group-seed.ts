import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import type { PrismaClient } from '@prisma/client';
import { loadCatalogProductMap } from './catalog-product-lookup';
import { slugKey } from '../lib/slug-key';
import type { ProductGroupSeed } from './product-group-csv';

type RecoRow = {
  nom_groupe: string;
  produit_code_kli: string;
  sous_famille: string;
  sous_sous_famille: string;
};

function majority(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = '';
  let max = 0;
  for (const [k, c] of counts) {
    if (c > max) {
      max = c;
      best = k;
    }
  }
  return best;
}

function parsePathPart(
  categoryPath: string | null | undefined,
  index: number,
): string {
  if (!categoryPath?.trim()) return '';
  const parts = categoryPath.split('>').map((p) => p.trim());
  return parts[index] ?? '';
}

export function readRecoRows(csvPath: string): RecoRow[] {
  const content = fs.readFileSync(csvPath, 'utf-8');
  const raw = parse<Record<string, string | undefined>>(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });

  const rows: RecoRow[] = [];
  for (const row of raw) {
    const nom = (row.nom_groupe ?? '').trim();
    const code = (row.produit_code_kli ?? row.Code ?? '').trim();
    if (!nom || !code) {
      continue;
    }
    rows.push({
      nom_groupe: nom,
      produit_code_kli: code,
      sous_famille: (row.sous_famille ?? '').trim(),
      sous_sous_famille: (row.sous_sous_famille ?? '').trim(),
    });
  }
  return rows;
}

export type BuildProductGroupSeedResult = {
  seeds: ProductGroupSeed[];
  catalogSource: 'prisma';
  catalogSize: number;
};

export async function buildProductGroupSeed(
  prisma: PrismaClient,
  recommendationsPath: string,
  sessionId?: string,
): Promise<BuildProductGroupSeedResult> {
  if (!fs.existsSync(recommendationsPath)) {
    throw new Error(`Fichier recommandations absent : ${recommendationsPath}`);
  }

  const recoRows = readRecoRows(recommendationsPath);
  // Catalogue vide toléré (édition non alimentée au lake → 0 produit, pas de repli N-1).
  const { map: productByCode, source: catalogSource } =
    await loadCatalogProductMap(prisma, sessionId, { allowEmpty: true });

  const byGroup = new Map<string, RecoRow[]>();
  for (const row of recoRows) {
    const list = byGroup.get(row.nom_groupe) ?? [];
    list.push(row);
    byGroup.set(row.nom_groupe, list);
  }

  const seeds: ProductGroupSeed[] = [];
  let sortOrder = 0;

  for (const [nameFr, members] of [...byGroup.entries()].sort(([a], [b]) =>
    a.localeCompare(b, 'fr'),
  )) {
    const groupKey = slugKey(nameFr) || '';
    const codes = [...new Set(members.map((m) => m.produit_code_kli))].sort();
    const primary =
      codes.find((c) => productByCode.get(c)?.imageId) ?? codes[0] ?? '';
    const primaryProduct = primary ? productByCode.get(primary) : undefined;

    const familyShort =
      primaryProduct?.familyShort?.trim() ||
      parsePathPart(primaryProduct?.categoryPath, 0) ||
      'Communication et Promotion';

    seeds.push({
      groupKey: groupKey || `group-${sortOrder}`,
      nameFr,
      nameEn: primaryProduct?.nameEn?.trim() ?? '',
      productCodes: codes,
      primaryProductCode: primary,
      familyShort,
      sousFamille: majority(members.map((m) => m.sous_famille)),
      sousSousFamille: majority(members.map((m) => m.sous_sous_famille)),
      descriptionFr: '',
      descriptionEn: '',
      descriptionSource: '',
      sortOrder: sortOrder++,
      needsReview: codes.some((c) => !productByCode.has(c)) ? 'true' : 'false',
    });
  }

  return {
    seeds,
    catalogSource,
    catalogSize: productByCode.size,
  };
}
