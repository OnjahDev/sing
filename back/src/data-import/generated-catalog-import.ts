import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { getItemsImageDir } from '../lib/data-paths';
import type { ImportReport } from '../lib/import-report';
import { productTypeFromCode } from '../lib/product-type-from-code';
import {
  generatedCatalogRowSchema,
  type GeneratedCatalogRow,
} from './generated-catalog-row.schema';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { DEFAULT_DEV_FACT, resolveDevFact } from '../klipso/klipso-devise';
import { removeRetiredProductsFromCarts } from './retired-products-cart-cleanup';

export type GeneratedCatalogImportResult = {
  productCount: number;
};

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

async function upsertImageId(
  prisma: PrismaClient,
  storageKey: string,
): Promise<string> {
  const row = await prisma.image.upsert({
    where: { storageKey },
    create: { storageKey },
    update: {},
  });
  return row.id;
}

function assertImageFileExists(
  imageDir: string,
  key: string,
  strict: boolean,
): void {
  const full = path.join(imageDir, key);
  if (!fs.existsSync(full)) {
    const msg = `Image manquante sur disque : ${key}`;
    if (strict) throw new Error(msg);
    console.warn(`[warn] ${msg}`);
  }
}

/** Clé composite `session_id → produit_code_kli` de la map d'overrides curés. */
export function imageMapKey(sessionId: string, code: string): string {
  return `${sessionId}\u0000${code}`;
}

/**
 * Overrides d'image **curés par produit ET scopés par session**
 * (`image_map.csv`, `session_id → produit_code_kli → image_storage_key`).
 *
 * Le scope session est essentiel : un même `produit_code_kli` (code Klipso) est réutilisé
 * d'un salon à l'autre en pointant vers des offres/codes marketing DIFFÉRENTS. Une map
 * globale par `produit_code_kli` appliquait donc les visuels curés d'un salon (ex. SILMO)
 * aux produits homonymes d'un autre salon (mislink). La clé `(session_id, produit_code_kli)`
 * confine chaque override à la session pour laquelle il a été curé.
 */
function loadImageMap(): Map<string, string> {
  const p =
    process.env.COMEXPOSIUM_IMAGE_MAP_CSV?.trim() ||
    path.join(getItemsImageDir(), 'image_map.csv');
  const map = new Map<string, string>();
  if (!fs.existsSync(p)) {
    throw new Error(
      `image_map.csv absent (${p}) — requis pour l'import catalogue généré.`,
    );
  }
  for (const r of readCsvRecords(p)) {
    const sessionId = r['session_id']?.trim();
    const code = r['produit_code_kli']?.trim();
    const key = r['image_storage_key']?.trim();
    if (sessionId && code && key) map.set(imageMapKey(sessionId, code), key);
  }
  return map;
}

/**
 * Pot commun d'images génériques VAS indexé par **code marketing**
 * (`image_map_marketing.csv`, `code_marketing → image_storage_key`).
 *
 * Contrairement à `image_map.csv` (clé `produit_code_kli`, visuels curés par produit),
 * un code marketing porte le même sens VAS quel que soit le salon : la même image
 * s'applique donc partout où ce code apparaît. À l'inverse, un même `produit_code_kli`
 * pointe vers des codes marketing DIFFÉRENTS selon le salon (le code Klipso est réutilisé),
 * ce qui rend une map globale par `produit_code_kli` non fiable en multi-salon. Cette map
 * sert de **repli additif** : elle ne s'applique qu'aux produits sans entrée dédiée dans
 * `image_map.csv`. Fichier absent → map vide (jamais requis, contrairement à `image_map.csv`).
 */
function loadMarketingImageMap(): Map<string, string> {
  const p =
    process.env.COMEXPOSIUM_IMAGE_MAP_MARKETING_CSV?.trim() ||
    path.join(getItemsImageDir(), 'image_map_marketing.csv');
  const map = new Map<string, string>();
  if (!fs.existsSync(p)) {
    return map;
  }
  for (const r of readCsvRecords(p)) {
    const code = r['code_marketing']?.trim();
    const key = r['image_storage_key']?.trim();
    if (code && key) map.set(code, key);
  }
  return map;
}

/**
 * Clé de stockage image d'un produit, dans l'ordre de priorité :
 * 1. override curé **scopé session** (`image_map.csv`, clé `(session_id, produit_code_kli)`) ;
 * 2. repli générique par **code marketing** (`image_map_marketing.csv`) ;
 * 3. `null` si aucune correspondance.
 *
 * L'override curé reste prioritaire pour ne jamais régresser un visuel choisi à la main
 * (ex. SILMO). Comme il est scopé session, il ne « bave » plus sur les produits homonymes
 * des autres salons, qui tombent alors sur l'image générique correcte de leur code marketing.
 */
export function resolveProductImageStorageKey(
  sessionId: string,
  code: string,
  codeMarketing: string | null,
  imageMap: Map<string, string>,
  marketingImageMap: Map<string, string>,
): string | null {
  return (
    imageMap.get(imageMapKey(sessionId, code)) ??
    (codeMarketing ? marketingImageMap.get(codeMarketing) : null) ??
    null
  );
}

export type ProductTextFields = {
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  textSource: 'lake' | 'none';
};

/** Textes depuis le catalogue généré (datalake) uniquement. */
export function resolveProductTextFields(
  row: Pick<
    GeneratedCatalogRow,
    'libelle_en' | 'libelle_court_en' | 'descriptif_fr' | 'descriptif_en'
  >,
): ProductTextFields {
  const lakeNameEn = (row.libelle_en ?? row.libelle_court_en ?? '').trim();
  const lakeDescriptionFr = row.descriptif_fr?.trim() || null;
  const lakeDescriptionEn = row.descriptif_en?.trim() || null;

  const hasLake = !!lakeNameEn || !!lakeDescriptionFr || !!lakeDescriptionEn;

  if (hasLake) {
    return {
      nameEn: lakeNameEn,
      descriptionFr: lakeDescriptionFr,
      descriptionEn: lakeDescriptionEn,
      textSource: 'lake',
    };
  }

  return {
    nameEn: '',
    descriptionFr: null,
    descriptionEn: null,
    textSource: 'none',
  };
}

/**
 * Chemin du `catalogue_vas_26.csv` pour une génération moteur :
 * `cataloguePath` explicite (webhook) ou `<processed>/../interim/catalogue_vas_26.csv`.
 */
export function resolveGeneratedCatalogCsvPath(
  processedDir: string,
  cataloguePath?: string | null,
): string | null {
  const explicit = cataloguePath?.trim();
  if (explicit) {
    return explicit;
  }
  const fallback = path.join(
    processedDir,
    '..',
    'interim',
    'catalogue_vas_26.csv',
  );
  return fallback;
}

/**
 * Importe le catalogue **généré** par vas_recommender (`catalogue_vas_26.csv`) :
 * upsert produits (dont `stock` / `stockDisponible`) et leurs images. Un produit neuf
 * est créé « Visible » (`ProductCatalogSetting.availableForAnalysis`) ; les produits
 * déjà présents conservent leur curation admin (cf. MR !27).
 */
export async function importGeneratedCatalogFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
  csvPath: string,
  sessionId = defaultSessionIdFromEnv(),
): Promise<GeneratedCatalogImportResult> {
  const resolved = csvPath.trim();
  if (!resolved) {
    throw new Error('Chemin catalogue généré vide.');
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Catalogue généré introuvable : ${resolved}`);
  }

  const fileLabel = path.basename(resolved);
  const rows = readCsvRecords(resolved);
  const valid = validateRows(
    rows,
    generatedCatalogRowSchema,
    fileLabel,
    report,
  );
  const imageMap = loadImageMap();
  const marketingImageMap = loadMarketingImageMap();
  const imageDir = getItemsImageDir();
  const strictImages = process.env.COMEXPOSIUM_VALIDATE_IMAGE_FILES === 'true';
  const currency = await resolveSessionCurrency(prisma, sessionId);

  const textSourceCounts = { lake: 0, none: 0 };
  for (const row of valid) {
    const { textSource } = resolveProductTextFields(row);
    textSourceCounts[textSource]++;
  }

  console.log(
    `Import catalogue généré : ${resolved} (${valid.length}/${rows.length} lignes valides), ` +
      `images via image_map (${imageMap.size}) + image_map_marketing (${marketingImageMap.size}), ` +
      `textes lake=${textSourceCounts.lake} aucun=${textSourceCounts.none}.`,
  );

  const toInt = (n: number | null): number | null =>
    n == null ? null : Math.round(n);

  for (const row of valid) {
    await upsertGeneratedCatalogRow({
      prisma,
      row,
      dryRun,
      report,
      fileLabel,
      imageMap,
      marketingImageMap,
      imageDir,
      strictImages,
      toInt,
      sessionId,
      currency,
    });
  }

  const retiredCsv = resolveRetiredProductsCsvPath(resolved);
  await deactivateRetiredProducts(prisma, sessionId, retiredCsv, dryRun);
  if (!dryRun) {
    // Ticket #50 : un produit retiré de la vente sort aussi des paniers et des briefs
    // pas encore envoyés à Klipso, avec un message au commercial.
    await removeRetiredProductsFromCarts(
      prisma,
      sessionId,
      readRetiredProductCodes(retiredCsv),
    );
  }

  if (dryRun) {
    console.log(
      `[dry-run] ${valid.length} produits (catalogue généré, pas d'écriture DB)`,
    );
  } else {
    console.log(
      `OK : ${valid.length} produits importés / mis à jour (catalogue généré).`,
    );
  }

  return { productCount: valid.length };
}

/**
 * List of the target-edition products withdrawn in Klipso (flagged invisible front AND
 * back), written by vas_recommender next to `catalogue_vas_26.csv` (ticket #46).
 */
export const RETIRED_PRODUCTS_CSV = 'catalogue_produits_retires.csv';

/** Chunk size of the `code IN (...)` list, well below the Postgres bind limit. */
const RETIRED_CODES_CHUNK = 1000;

export function resolveRetiredProductsCsvPath(catalogCsvPath: string): string {
  return path.join(path.dirname(catalogCsvPath), RETIRED_PRODUCTS_CSV);
}

/** Distinct product codes listed in the retired file; empty when there is no file. */
export function readRetiredProductCodes(csvPath: string): string[] {
  if (!fs.existsSync(csvPath)) {
    return [];
  }
  return [
    ...new Set(
      readCsvRecords(csvPath)
        .map((r) => (r.produit_code_kli ?? '').trim())
        .filter((code) => code.length > 0),
    ),
  ];
}

/**
 * Deactivates (`Product.isActive = false`) the session products withdrawn in Klipso.
 * They leave the catalogue, the recommendations and the scores shown to sales people,
 * but are never deleted: quotes may point to them (carts and unsent briefs are cleaned
 * afterwards, see removeRetiredProductsFromCarts). A product listed again by
 * a later generation is reactivated by the catalogue upsert (`isActive: true`).
 * No file (engine older than #46) = nothing to deactivate. Returns the product count.
 */
export async function deactivateRetiredProducts(
  prisma: PrismaClient,
  sessionId: string,
  csvPath: string,
  dryRun: boolean,
): Promise<number> {
  if (!fs.existsSync(csvPath)) {
    console.log(
      `Pas de liste de produits retirés Klipso (${csvPath}) : aucun masquage.`,
    );
    return 0;
  }
  const codes = readRetiredProductCodes(csvPath);
  if (codes.length === 0) {
    return 0;
  }
  if (dryRun) {
    console.log(
      `[dry-run] ${codes.length} produit(s) retiré(s) Klipso à masquer (pas d'écriture DB)`,
    );
    return 0;
  }
  let deactivated = 0;
  for (let i = 0; i < codes.length; i += RETIRED_CODES_CHUNK) {
    const { count } = await prisma.product.updateMany({
      where: {
        sessionId,
        code: { in: codes.slice(i, i + RETIRED_CODES_CHUNK) },
        isActive: true,
      },
      data: { isActive: false },
    });
    deactivated += count;
  }
  console.log(
    `Produits retirés Klipso (invisibles front + back) : ${codes.length} listé(s), ` +
      `${deactivated} masqué(s) en base.`,
  );
  return deactivated;
}

/**
 * Devise de facturation du salon (`klipso.evenement.DevisesFact`, remontée sur la session
 * par l'enrichissement datalake). Repli `EUR` tant qu'elle n'est pas résolue — c'est aussi
 * ce que fait Gaia quand l'évènement ne déclare rien (LENI, ticket #50738). Concrètement,
 * seule la famille Vinexpo Americas sort de l'euro (USD).
 */
async function resolveSessionCurrency(
  prisma: PrismaClient,
  sessionId: string,
): Promise<string> {
  const session = await prisma.expoSession.findUnique({
    where: { id: sessionId },
    select: { klipsoDevise: true },
  });
  return resolveDevFact(session?.klipsoDevise);
}

/**
 * Parse une DLC VAS (`date_limite_commande_vas`) normalisée en ISO `YYYY-MM-DD` par le
 * recommender. Valeur absente ou non parsable → `null` (champ optionnel `@db.Date`).
 */
function parseIsoDate(value: string | null): Date | null {
  if (!value) return null;
  const iso = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function upsertGeneratedCatalogRow(params: {
  prisma: PrismaClient;
  row: GeneratedCatalogRow;
  dryRun: boolean;
  report: ImportReport;
  fileLabel: string;
  imageMap: Map<string, string>;
  marketingImageMap: Map<string, string>;
  imageDir: string;
  strictImages: boolean;
  toInt: (n: number | null) => number | null;
  sessionId: string;
  /** Devise du salon, résolue une fois pour tout l'import (défaut `EUR`). */
  currency?: string;
}): Promise<void> {
  const {
    prisma,
    row,
    dryRun,
    report,
    fileLabel,
    imageMap,
    marketingImageMap,
    imageDir,
    strictImages,
    toInt,
    sessionId,
    currency = DEFAULT_DEV_FACT,
  } = params;

  // ID interne scopé session. Le GUID Klipso (`produit_id_kli`) est partagé entre
  // éditions et salons : avec un `@id` global, un upsert by-id rattacherait le produit
  // au PREMIER salon qui l'importe, laissant les salons suivants sans produits. On
  // préfixe donc l'id par la session à la création, et on upsert sur la clé métier
  // (sessionId, code) — cf. @@unique([sessionId, code]) sur le modèle Product.
  const id = `${sessionId}:${row.produit_id_kli}`;
  const code = row.produit_code_kli;
  const nameFr = (row.article_nom_kli ?? row.article_nom ?? '').trim();
  const categoryPath =
    [row.famille, row.sous_famille, row.sous_sous_famille]
      .map((s) => s?.trim())
      .filter((s): s is string => !!s)
      .join(' > ') || null;
  const price = row.tarif_base_produit ?? 0;
  const codeMarketing = row.code_marketing?.trim() || null;
  const storageKey = resolveProductImageStorageKey(
    sessionId,
    code,
    codeMarketing,
    imageMap,
    marketingImageMap,
  );
  if (storageKey) assertImageFileExists(imageDir, storageKey, strictImages);
  const textFields = resolveProductTextFields(row);

  const data = {
    code,
    klipsoProduitId: row.produit_id_kli,
    nameFr,
    nameEn: textFields.nameEn,
    descriptionFr: textFields.descriptionFr,
    descriptionEn: textFields.descriptionEn,
    familyShort: row.famille?.trim() || row.sous_famille?.trim() || null,
    categoryPath,
    basePrice: new Prisma.Decimal(price.toFixed(2)),
    currency,
    type: productTypeFromCode(code),
    stock: toInt(row.stock),
    stockDisponible: toInt(row.stock_disponible),
    dateLimiteCommandeVas: parseIsoDate(row.date_limite_commande_vas),
    kpiDigitaux: row.kpi_digitaux,
    margeInterneVas: row.marge_interne_vas,
    // Listed by the engine = on sale: reactivates a product previously withdrawn in
    // Klipso and listed again (see deactivateRetiredProducts).
    isActive: true,
  };

  if (dryRun) {
    report.recordOk(fileLabel);
    return;
  }

  // Existence AVANT l'upsert : un produit absent est neuf (branche `create`), un produit
  // présent sera mis à jour. On s'en sert plus bas pour ne rendre visibles que les neufs.
  const isNewProduct =
    (await prisma.product.findUnique({
      where: { sessionId_code: { sessionId, code } },
      select: { id: true },
    })) === null;

  // Upsert sur la clé métier (sessionId, code), pas sur l'id global : un produit déjà
  // présent conserve son id d'origine (branche `update`), un produit neuf est créé avec
  // l'id scopé session (branche `create`).
  const upserted = await prisma.product.upsert({
    where: { sessionId_code: { sessionId, code } },
    create: { id, sessionId, ...data },
    update: { ...data },
  });
  // `upserted.id` = id réel en base (legacy GUID brut pour un produit déjà présent, id
  // scopé pour un produit neuf) → FK cohérente pour l'image ci-dessous.
  const imageId = storageKey ? await upsertImageId(prisma, storageKey) : null;
  await prisma.product.update({
    where: { id: upserted.id },
    data: { imageId },
  });

  // Produit neuf → coché « Visible » (availableForAnalysis=true) par défaut, pour qu'un
  // salon fraîchement importé arrive avec un catalogue VAS déjà peuplé. On ne crée la
  // ligne QUE pour les produits neufs : un ré-import ne retouche jamais la curation admin
  // d'un produit existant (masquage matérialisé par une ligne à false OU par l'absence de
  // ligne). Sans ce garde, un ré-import re-révélerait les produits masqués. cf. MR !27.
  if (isNewProduct) {
    await prisma.productCatalogSetting.create({
      data: { productId: upserted.id, sessionId, availableForAnalysis: true },
    });
  }
  report.recordOk(fileLabel);
}
