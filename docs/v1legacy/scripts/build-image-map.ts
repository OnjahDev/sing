/**
 * Construit `data/input/image_map.csv` : la table de correspondance **standalone** qui
 * recolle les images (que le datalake ne porte pas) au catalogue généré par vas_recommender.
 *
 * Source : l'export SILMO (`*-1.csv` = principal, `*-2.csv` = images secondaires). On
 * reprend la même logique d'image que l'import catalogue SILMO (image principale du
 * `-1.csv`, complétée par les images du `-2.csv`), et on indexe par `produit_code_kli`
 * (= `Code` SILMO = `Product.code`), clé de jointure du catalogue généré.
 *
 * Sortie (versionnée) : `produit_code_kli,image_storage_key` — une ligne par produit
 * ayant une image. Les produits sans image ne sont pas écrits (imageId restera null).
 *
 * Usage : `npm run data:build-image-map`
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { getDataInputDir } from '../src/lib/data-paths';
import { silmoCsvImageToStorageKey } from './csv/silmo-image';

function readCsvRecords(filePath: string): Record<string, string>[] {
  return parse(fs.readFileSync(filePath, 'utf-8'), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });
}

function findSilmoCsvFiles(inputDir: string): { main: string; images: string } {
  const files = fs.readdirSync(inputDir);
  const main =
    process.env.COMEXPOSIUM_SILMO_CSV_MAIN?.trim() ||
    files.find(
      (f) =>
        /SILMO26.*-1\.csv$/i.test(f) &&
        f.toLowerCase().includes('commercialis'),
    );
  const imagesFile =
    process.env.COMEXPOSIUM_SILMO_CSV_IMAGES?.trim() ||
    files.find(
      (f) =>
        /SILMO26.*-2\.csv$/i.test(f) &&
        f.toLowerCase().includes('commercialis'),
    );
  if (!main)
    throw new Error(`Aucun fichier catalogue SILMO (*-1.csv) dans ${inputDir}`);
  if (!imagesFile)
    throw new Error(`Aucun fichier images SILMO (*-2.csv) dans ${inputDir}`);
  return {
    main: path.join(inputDir, main),
    images: path.join(inputDir, imagesFile),
  };
}

function main(): void {
  const inputDir = getDataInputDir();
  const { main: mainCsv, images: imagesCsv } = findSilmoCsvFiles(inputDir);

  // Images secondaires, indexées par Identifiant (= Id du -2.csv).
  const imagesByIdentifiant = new Map<string, string[]>();
  for (const r of readCsvRecords(imagesCsv)) {
    const id = r['Id']?.trim();
    if (!id) continue;
    const keys = [r['Image'], r['Image 2'], r['Image 3']]
      .map((c) => silmoCsvImageToStorageKey(c))
      .filter((k): k is string => k != null);
    imagesByIdentifiant.set(id, [...new Set(keys)]);
  }

  const rowsMain = readCsvRecords(mainCsv);
  const out = new Map<string, string>(); // produit_code_kli → image_storage_key
  let withoutImage = 0;
  for (const row of rowsMain) {
    const code = row['Code']?.trim();
    const identifiant = row['Identifiant']?.trim();
    if (!code) continue;
    const primary = silmoCsvImageToStorageKey(row['Image']);
    const extras = identifiant
      ? (imagesByIdentifiant.get(identifiant) ?? [])
      : [];
    const allKeys = [...new Set([...(primary ? [primary] : []), ...extras])];
    if (allKeys.length === 0) {
      withoutImage++;
      continue;
    }
    if (!out.has(code)) out.set(code, allKeys[0]); // image principale (1ʳᵉ)
  }

  const outPath =
    process.env.COMEXPOSIUM_IMAGE_MAP_CSV?.trim() ||
    path.join(inputDir, 'image_map.csv');
  const lines = ['produit_code_kli,image_storage_key'];
  for (const [code, key] of out) lines.push(`${code},${key}`);
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf-8');

  console.log(
    `✓ image_map.csv : ${out.size} produit(s) avec image, ${withoutImage} sans → ${outPath}`,
  );
}

main();
