import type { PrismaClient } from '@prisma/client';
import {
  type CodeMarketingLabels,
  resolveGroupName,
} from '../lib/code-marketing-labels';
import { slugKey } from '../lib/slug-key';
import {
  type CatalogProductForScripts,
  loadCatalogProductMap,
} from './catalog-product-lookup';
import type { ProductGroupSeed } from './product-group-csv';

export type CatalogueGroupRow = {
  code_marketing: string;
  article_nom_kli: string;
  produit_code_kli: string;
  sous_famille: string;
  sous_sous_famille: string;
  family_short: string;
  article_nom: string;
  name_en: string;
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

/**
 * Builds group seeds from the datalake catalogue: one card per `code_marketing`.
 *
 * Card name (issue #47): curated `nomGroupeMap` label, else the generic label of
 * the code in the VAS nomenclature, else the code itself — never a format name.
 * Card key: slug of the curated label when there is one (keeps existing keys and
 * description caches), else slug of the code marketing, so codes sharing a
 * nomenclature label (e.g. `VCPPP05`/`VCPPP06` → `VCPPP01`) stay separate cards.
 */
export function buildProductGroupSeedFromDatalake(
  rows: CatalogueGroupRow[],
  nomGroupeMap: Record<string, string>,
  productByCode: Map<
    string,
    {
      imageId: string | null;
      familyShort: string | null;
      categoryPath: string | null;
      nameEn: string | null;
    }
  >,
  labels: CodeMarketingLabels = new Map(),
): ProductGroupSeed[] {
  const byMarketing = new Map<string, CatalogueGroupRow[]>();
  for (const row of rows) {
    const code = row.code_marketing?.trim();
    const productCode = row.produit_code_kli?.trim();
    if (!code || !productCode) continue;
    const list = byMarketing.get(code) ?? [];
    list.push(row);
    byMarketing.set(code, list);
  }

  const seeds: ProductGroupSeed[] = [];
  let sortOrder = 0;

  for (const [codeMarketing, members] of [...byMarketing.entries()].sort(
    ([a], [b]) => a.localeCompare(b, 'fr'),
  )) {
    const nameFr = resolveGroupName(codeMarketing, nomGroupeMap, labels);
    const curated = Boolean(nomGroupeMap[codeMarketing]?.trim());
    const groupKey =
      (curated ? slugKey(nameFr) : '') || slugKey(codeMarketing) || '';
    const codes = [
      ...new Set(members.map((m) => m.produit_code_kli.trim()).filter(Boolean)),
    ].sort();
    const primary =
      codes.find((c) => productByCode.get(c)?.imageId) ?? codes[0] ?? '';
    const primaryProduct = primary ? productByCode.get(primary) : undefined;
    const primaryRow =
      members.find((m) => m.produit_code_kli.trim() === primary) ?? members[0];

    const familyShort =
      primaryProduct?.familyShort?.trim() ||
      primaryRow?.family_short?.trim() ||
      parsePathPart(primaryProduct?.categoryPath, 0) ||
      'Communication et Promotion';

    seeds.push({
      groupKey: groupKey || `group-${sortOrder}`,
      nameFr,
      nameEn:
        primaryProduct?.nameEn?.trim() ||
        primaryRow?.name_en?.trim() ||
        primaryRow?.article_nom?.trim() ||
        '',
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

  return seeds;
}

export type BuildProductGroupSeedFromDatalakeResult = {
  seeds: ProductGroupSeed[];
  catalogSource: 'prisma';
  catalogSize: number;
  productByCode: Map<string, CatalogProductForScripts>;
};

export async function buildProductGroupSeedFromDatalakeWithCatalog(
  prisma: PrismaClient,
  rows: CatalogueGroupRow[],
  nomGroupeMap: Record<string, string>,
  sessionId?: string,
  labels: CodeMarketingLabels = new Map(),
): Promise<BuildProductGroupSeedFromDatalakeResult> {
  // Catalogue vide toléré : une édition non encore alimentée au lake a 0 produit
  // (décision produit, pas de repli N-1) → seeds vides, pas d'erreur de provisioning.
  const { map: dbMap } = await loadCatalogProductMap(prisma, sessionId, {
    allowEmpty: true,
  });
  const productByCode = dbMap;
  const catalogSource = 'prisma';
  const seeds = buildProductGroupSeedFromDatalake(
    rows,
    nomGroupeMap,
    productByCode,
    labels,
  );
  return {
    seeds,
    catalogSource,
    catalogSize: productByCode.size,
    productByCode,
  };
}
