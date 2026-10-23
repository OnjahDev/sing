import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export const PRODUCT_GROUP_CSV_HEADER =
  'groupKey,nameFr,nameEn,productCodes,primaryProductCode,familyShort,sousFamille,sousSousFamille,descriptionFr,descriptionEn,descriptionSource,sortOrder,needsReview';

export type ProductGroupSeed = {
  groupKey: string;
  nameFr: string;
  nameEn: string;
  productCodes: string[];
  primaryProductCode: string;
  familyShort: string;
  sousFamille: string;
  sousSousFamille: string;
  descriptionFr: string;
  descriptionEn: string;
  descriptionSource: string;
  sortOrder: number;
  needsReview: string;
};

export type ProductGroupCsvRow = Record<string, string>;

export function seedToCsvRow(seed: ProductGroupSeed): ProductGroupCsvRow {
  return {
    groupKey: seed.groupKey,
    nameFr: seed.nameFr,
    nameEn: seed.nameEn,
    productCodes: seed.productCodes.join(';'),
    primaryProductCode: seed.primaryProductCode,
    familyShort: seed.familyShort,
    sousFamille: seed.sousFamille,
    sousSousFamille: seed.sousSousFamille,
    descriptionFr: seed.descriptionFr,
    descriptionEn: seed.descriptionEn,
    descriptionSource: seed.descriptionSource,
    sortOrder: String(seed.sortOrder),
    needsReview: seed.needsReview,
  };
}

export function readProductGroupsCsv(filePath: string): ProductGroupCsvRow[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

export function writeProductGroupsCsv(
  filePath: string,
  rows: ProductGroupCsvRow[],
): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, stringify(rows, { header: true }), 'utf-8');
}
