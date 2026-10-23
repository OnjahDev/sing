import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { parse } from 'csv-parse';
import type { PrismaClient } from '@prisma/client';
import type { z } from 'zod';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import type { ImportReport } from '../lib/import-report';
import {
  deleteScoreGeneration,
  findGenerationIdsReferencedByTasks,
  purgeOldScoreGenerations,
} from '../recommendations/product-score-generation-retention';
import {
  recommendationsCsvRowSchema,
  type RecommendationsCsvRow,
} from './recommendations-csv-row.schema';

/** Résultat d'un import reco (null en dry-run) — permet de relier la génération créée. */
export type RecommendationsImportResult = {
  generationId: string;
  recommendationCount: number;
  exhibitorCount: number;
} | null;

type AggregatedRecommendation = {
  compte: string;
  catalogProductCode: string;
  score: number;
  codeMarketingEnriched: string;
  frequency: number | null;
  recency: number | null;
  logic: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
};

/** Taille maximale d'une ligne CSV : au-delà, fichier corrompu, l'import est rejeté. */
const MAX_RECORD_SIZE = 64 * 1024;

/** Nombre de lignes invalides gardées en détail (avec leur contenu) dans le rapport. */
export const MAX_DETAILED_ROW_ERRORS = 1000;

/**
 * Lit le CSV en flux, enregistrement par enregistrement. Le fichier SIAL dépasse
 * 1 Go : un `readFileSync` dépasse la taille maximale d'une chaîne Node (~512 Mo,
 * ticket #52) et garderait de toute façon toutes les lignes en mémoire.
 */
export async function* readCsvRecords(
  filePath: string,
): AsyncGenerator<Record<string, string>> {
  const parser = parse({
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    max_record_size: MAX_RECORD_SIZE,
  });
  // `pipeline` propage une erreur de lecture au parseur (l'itération la rejette)
  // et détruit le flux fichier si l'itération s'arrête avant la fin.
  pipeline(fs.createReadStream(filePath), parser, () => {
    // Erreurs déjà remontées par l'itération sur `parser`.
  });
  for await (const record of parser) {
    yield record as Record<string, string>;
  }
}

/**
 * Valide chaque enregistrement à la volée ; les lignes invalides vont au rapport
 * (numéro = index d'enregistrement + 2, comme avant la lecture en flux). Seules
 * les `MAX_DETAILED_ROW_ERRORS` premières gardent leur détail, les suivantes sont
 * seulement comptées. `onInvalidRow` reçoit le total au fil de l'eau.
 */
async function* validateRows<T>(
  rows: AsyncIterable<Record<string, string>>,
  schema: z.ZodType<T>,
  fileLabel: string,
  report: ImportReport,
  onInvalidRow: () => void,
): AsyncGenerator<T> {
  let index = 0;
  let invalidCount = 0;
  for await (const raw of rows) {
    const result = schema.safeParse(raw);
    if (result.success) {
      yield result.data;
    } else {
      invalidCount += 1;
      onInvalidRow();
      if (invalidCount <= MAX_DETAILED_ROW_ERRORS) {
        report.recordError({
          file: fileLabel,
          row: index + 2, // +1 entête, +1 index 1-based
          reason: result.error.issues
            .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
            .join('; '),
          data: raw,
        });
      } else {
        report.recordOmittedError(fileLabel);
      }
    }
    index += 1;
  }
}

/**
 * Partage une seule instance par valeur de chaîne. Les colonnes texte agrégées
 * (compte, code, logique, familles) ont peu de valeurs distinctes mais sont
 * répétées sur ~1M couples : sans ce partage, chaque couple garde ses copies.
 */
function createStringInterner(): (value: string) => string {
  const pool = new Map<string, string>();
  return (value) => {
    const existing = pool.get(value);
    if (existing !== undefined) {
      return existing;
    }
    pool.set(value, value);
    return value;
  };
}

function sumNullableFrequency(
  a: number | null,
  b: number | null,
): number | null {
  if (a == null && b == null) {
    return null;
  }
  return (a ?? 0) + (b ?? 0);
}

function minNullableRecency(a: number | null, b: number | null): number | null {
  if (a == null) {
    return b;
  }
  if (b == null) {
    return a;
  }
  return Math.min(a, b);
}

function mergeAggregatedRecommendation(
  prev: AggregatedRecommendation | undefined,
  row: RecommendationsCsvRow,
  intern: (value: string) => string,
): AggregatedRecommendation {
  const compte = intern(row.Compte.trim());
  const catalogProductCode = intern(row.catalogProductCode);
  const codeMarketingEnriched = intern(row.code_marketing_enriched.trim());
  const logic = intern(row.Logique.trim());
  const score = row.score;
  const frequency = row.frequence;
  const recency = row.recence;
  const sousFamilleRaw = row.sous_famille?.trim();
  const sousFamille = sousFamilleRaw ? intern(sousFamilleRaw) : null;
  const sousSousFamilleRaw = row.sous_sous_famille?.trim();
  const sousSousFamille = sousSousFamilleRaw
    ? intern(sousSousFamilleRaw)
    : null;

  if (!prev) {
    return {
      compte,
      catalogProductCode,
      score,
      codeMarketingEnriched,
      frequency,
      recency,
      logic,
      sousFamille,
      sousSousFamille,
    };
  }

  const mergedFrequency = sumNullableFrequency(prev.frequency, frequency);
  const mergedRecency = minNullableRecency(prev.recency, recency);

  if (score > prev.score) {
    return {
      compte,
      catalogProductCode,
      score,
      codeMarketingEnriched,
      frequency: mergedFrequency,
      recency: mergedRecency,
      logic,
      sousFamille,
      sousSousFamille,
    };
  }

  return {
    ...prev,
    frequency: mergedFrequency,
    recency: mergedRecency,
  };
}

/**
 * Construit la map `nom de compte (trim)` → `ids exposants`, qui détecte les
 * homonymes : un nom partagé par plusieurs comptes SF distincts mappe >1 id.
 */
export function buildIdsByCompanyName(
  exhibitorRows: { id: string; companyName: string }[],
): Map<string, string[]> {
  const idsByCompanyName = new Map<string, string[]>();
  for (const e of exhibitorRows) {
    const name = e.companyName.trim();
    const list = idsByCompanyName.get(name) ?? [];
    list.push(e.id);
    idsByCompanyName.set(name, list);
  }
  return idsByCompanyName;
}

/** Résultat d'appariement d'une reco (clé par nom de compte) aux exposants. */
export type ExhibitorMatch =
  | { kind: 'unknown' }
  | { kind: 'matched'; exhibitorIds: string[]; isHomonym: boolean };

/**
 * Apparie une recommandation (clé par `Compte`/nom) aux exposants de la session.
 *
 * Le CSV reco ne porte pas d'`ID SF compte` (le moteur agrège l'historique par
 * nom de compte), donc l'appariement se fait par nom. Quand un nom mappe plusieurs
 * exposants (homonymes = comptes SF distincts, ex. RETROMOBILE 2027), on renvoie
 * TOUS les ids : l'appelant applique les mêmes scores à chacun, ce qui est cohérent
 * avec un moteur qui calcule déjà au niveau du nom — et strictement mieux que de
 * n'en scorer aucun. Une attribution par compte SF nécessiterait l'Option B
 * (propager `ID SF compte` de bout en bout côté moteur).
 */
export function matchExhibitorsForCompte(
  idsByCompanyName: Map<string, string[]>,
  compte: string,
): ExhibitorMatch {
  const exhibitorIds = idsByCompanyName.get(compte.trim());
  if (!exhibitorIds?.length) {
    return { kind: 'unknown' };
  }
  return { kind: 'matched', exhibitorIds, isHomonym: exhibitorIds.length > 1 };
}

/**
 * Importe les scores reco par exposant×produit et crée une `ProductScoreGeneration`.
 *
 * Le chemin CSV : `explicitCsvPath` (prioritaire, utilisé par le service Nest pour
 * pointer la sortie d'un job) > `COMEXPOSIUM_RECO_PRODUITS_CSV` (injecté depuis la
 * dernière génération vas_recommender par `import-data.ts`). Aucun défaut statique :
 * les recommandations sont produites par le pipeline reco (`npm run data:reco`).
 * Retourne l'id de génération + compteurs (null en dry-run) pour relier un `RecoJob`.
 *
 * Après succès, purge les anciennes générations du salon (rétention, #56) ; en cas
 * d'échec, supprime la génération partielle avant de relancer l'erreur.
 */
export async function importExhibitorRecommendationsFromCsv(
  prisma: PrismaClient,
  dryRun: boolean,
  report: ImportReport,
  explicitCsvPath?: string,
  sessionId = defaultSessionIdFromEnv(),
  onProgress?: (done: number, total: number) => void | Promise<void>,
): Promise<RecommendationsImportResult> {
  const csvPath =
    explicitCsvPath?.trim() ||
    process.env.COMEXPOSIUM_RECO_PRODUITS_CSV?.trim();
  if (!csvPath) {
    throw new Error(
      'Aucune source de recommandations : lancez `npm run data:reco` (génération vas_recommender) ou définissez COMEXPOSIUM_RECO_PRODUITS_CSV.',
    );
  }
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Fichier recommandations obligatoire absent : ${csvPath}`);
  }

  const fileLabel = path.basename(csvPath);

  /** Compte (nom) → liste d’ids exposants (détection homonymes), scopé session.
   * `deleted: false` exclut les doublons SF marqués « à supprimer » — sinon un homonyme
   * fantôme fait passer un compte réel en « homonyme » et lui fait perdre ses recos. */
  const exhibitorRows = await prisma.exhibitor.findMany({
    where: { sessionId, deleted: false },
    select: { id: true, companyName: true },
  });
  const idsByCompanyName = buildIdsByCompanyName(exhibitorRows);

  /** Clé `Compte\tproduit_code_kli` → agrégation (score max, freq somme, recence min).
   * Seule structure proportionnelle au volume : un élément par couple distinct (pas
   * par ligne CSV) ; les lignes brutes ne sont jamais conservées. */
  const aggregated = new Map<string, AggregatedRecommendation>();
  const intern = createStringInterner();
  let validRowCount = 0;
  let invalidRowCount = 0;
  for await (const row of validateRows(
    readCsvRecords(csvPath),
    recommendationsCsvRowSchema,
    fileLabel,
    report,
    () => {
      invalidRowCount += 1;
    },
  )) {
    validRowCount += 1;
    const compte = row.Compte.trim();
    const catalogProductCode = row.catalogProductCode;
    if (!compte || !catalogProductCode) {
      continue;
    }
    const key = `${compte}\t${catalogProductCode}`;
    aggregated.set(
      key,
      mergeAggregatedRecommendation(aggregated.get(key), row, intern),
    );
  }

  console.log(
    `Import recommandations : ${aggregated.size} couples exposant×produit (${validRowCount} lignes CSV).`,
  );
  if (invalidRowCount > 0) {
    console.warn(
      `[warn] recommendations : ${invalidRowCount} ligne(s) invalide(s) ignorée(s) (détail des ${Math.min(invalidRowCount, MAX_DETAILED_ROW_ERRORS)} première(s) dans le rapport d'import).`,
    );
  }

  if (dryRun) {
    aggregated.forEach(() => {
      report.recordOk(fileLabel);
    });
    console.log(`[dry-run] ${aggregated.size} scores (pas d'écriture DB)`);
    return null;
  }

  const generation = await prisma.productScoreGeneration.create({
    data: {
      sessionId,
      recommendationCount: 0,
      exhibitorCount: 0,
    },
  });

  let result: NonNullable<RecommendationsImportResult>;
  try {
    result = await writeGenerationScores(
      prisma,
      report,
      fileLabel,
      sessionId,
      generation.id,
      aggregated,
      idsByCompanyName,
      onProgress,
    );
  } catch (error) {
    // Import en échec : la génération partielle ne doit laisser aucune ligne, ni
    // devenir la « dernière génération » lue par le catalogue (#56). L'erreur
    // d'origine est toujours relancée, même si le nettoyage échoue.
    await cleanupFailedGeneration(prisma, sessionId, generation.id);
    throw error;
  }

  // Rétention : ne garder que les N dernières générations du salon (#56).
  // Best-effort : une purge en échec ne fait jamais échouer l'import.
  try {
    const purge = await purgeOldScoreGenerations(prisma, sessionId, {
      protectedGenerationIds: [generation.id],
    });
    if (purge.purgedGenerationIds.length > 0) {
      console.log(
        `Rétention scores (${sessionId}) : ${purge.purgedGenerationIds.length} ancienne(s) génération(s) purgée(s), ${purge.deletedScoreCount} ligne(s) supprimée(s) (${purge.keptHeaderIds.length} en-tête(s) gardé(s), référencé(s) par une tâche SF).`,
      );
    }
  } catch (error) {
    console.warn(
      `[warn] Rétention scores (${sessionId}) : purge des anciennes générations en échec, import conservé (${formatError(error)}).`,
    );
  }

  return result;
}

async function cleanupFailedGeneration(
  prisma: PrismaClient,
  sessionId: string,
  generationId: string,
): Promise<void> {
  try {
    // Une tâche SF a pu pointer entre-temps sur cette génération (FK Restrict) :
    // vider ses scores puis échouer sur l'en-tête laisserait au salon une
    // « dernière génération » vide. On la laisse alors telle quelle.
    const referenced = await findGenerationIdsReferencedByTasks(prisma, [
      generationId,
    ]);
    if (referenced.has(generationId)) {
      console.warn(
        `[warn] recommendations : import en échec, génération partielle ${generationId} conservée telle quelle (référencée par une tâche SF) : à nettoyer à la main.`,
      );
      return;
    }
    const deleted = await deleteScoreGeneration(
      prisma,
      sessionId,
      generationId,
    );
    console.warn(
      `[warn] recommendations : import en échec, génération partielle ${generationId} supprimée (${deleted} ligne(s)).`,
    );
  } catch (cleanupError) {
    console.warn(
      `[warn] recommendations : import en échec et nettoyage de la génération partielle ${generationId} impossible (${formatError(cleanupError)}).`,
    );
  }
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Écrit les scores d'une génération fraîche par lots, puis met à jour ses compteurs.
 */
async function writeGenerationScores(
  prisma: PrismaClient,
  report: ImportReport,
  fileLabel: string,
  sessionId: string,
  generationId: string,
  aggregated: Map<string, AggregatedRecommendation>,
  idsByCompanyName: Map<string, string[]>,
  onProgress?: (done: number, total: number) => void | Promise<void>,
): Promise<NonNullable<RecommendationsImportResult>> {
  const importedExhibitorIds = new Set<string>();

  const products = await prisma.product.findMany({
    where: { sessionId },
    select: { id: true, code: true },
  });
  const productIdsByCode = new Map(
    products.map((p) => [p.code.trim(), p.id] as const),
  );

  let importedCount = 0;
  let skippedUnknownProduct = 0;
  let skippedUnknownExhibitor = 0;
  const skippedExhibitorNames = new Set<string>();
  const skippedByCatalogCode = new Map<string, number>();

  // Insertion par lots : sur les gros salons (ex. SIAL ≈ 3 900 exposants × 358
  // produits ≈ 930 k couples), un `create` par ligne = autant d'allers-retours SQL
  // → import de plusieurs dizaines de minutes (job figé à 0 %). On bufferise puis
  // `createMany` par paquets. La génération étant fraîche, (exhibitorId, productId)
  // est unique : `skipDuplicates` reste un garde-fou.
  const CREATE_MANY_BATCH = 5000;
  const toCreate: {
    productScoreGenerationId: string;
    exhibitorId: string;
    productId: string;
    score: number;
    productCode: string;
    codeMarketingEnriched: string;
    frequency: number | null;
    recency: number | null;
    logic: string;
    sousFamille: string | null;
    sousSousFamille: string | null;
  }[] = [];

  const flush = async (): Promise<void> => {
    if (toCreate.length === 0) {
      return;
    }
    await prisma.exhibitorProductScore.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
    toCreate.length = 0;
  };

  const total = aggregated.size;
  let processed = 0;
  // Homonymes : scores dupliqués sur tous les exposants partageant un nom.
  let homonymCoupleCount = 0;
  const homonymNames = new Set<string>();
  for (const entry of aggregated.values()) {
    processed += 1;
    const {
      compte,
      catalogProductCode,
      score,
      codeMarketingEnriched,
      frequency,
      recency,
      logic,
      sousFamille,
      sousSousFamille,
    } = entry;
    const match = matchExhibitorsForCompte(idsByCompanyName, compte);
    if (match.kind === 'unknown') {
      skippedUnknownExhibitor += 1;
      skippedExhibitorNames.add(compte);
      continue;
    }
    const productId = productIdsByCode.get(catalogProductCode);
    if (!productId) {
      skippedUnknownProduct += 1;
      skippedByCatalogCode.set(
        catalogProductCode,
        (skippedByCatalogCode.get(catalogProductCode) ?? 0) + 1,
      );
      continue;
    }

    // Homonymes (nom partagé par plusieurs comptes SF) : le moteur reco calcule
    // les scores au niveau du nom (le CSV n'a pas d'`ID SF compte`), on les applique
    // donc à TOUS les exposants du nom plutôt que de n'en scorer aucun. Cf.
    // `matchExhibitorsForCompte`. Désambiguïsation par compte = Option B (moteur).
    if (match.isHomonym) {
      homonymNames.add(compte);
    }
    for (const exhibitorId of match.exhibitorIds) {
      toCreate.push({
        productScoreGenerationId: generationId,
        exhibitorId,
        productId,
        score,
        productCode: catalogProductCode,
        codeMarketingEnriched,
        frequency,
        recency,
        logic,
        sousFamille,
        sousSousFamille,
      });
      importedExhibitorIds.add(exhibitorId);
      importedCount += 1;
      if (match.isHomonym) {
        homonymCoupleCount += 1;
      }
      report.recordOk(fileLabel);

      if (toCreate.length >= CREATE_MANY_BATCH) {
        await flush();
        await onProgress?.(processed, total);
      }
    }
  }
  await flush();
  await onProgress?.(total, total);

  console.log(
    `Import recommandations : ${importedCount} couple(s) écrit(s) en base (catalogue : ${products.length} produit(s)).`,
  );

  if (homonymNames.size > 0) {
    const names = [...homonymNames].sort().join(' ; ');
    console.warn(
      `[warn] recommendations : ${homonymNames.size} nom(s) de compte homonyme(s) — mêmes scores appliqués à tous les exposants partageant le nom (${homonymCoupleCount} couple(s) concernés). Attribution par compte SF = Option B (moteur) (${names}).`,
    );
  }

  if (skippedUnknownProduct > 0) {
    const codeDetails = [...skippedByCatalogCode.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => `${code} (${count})`)
      .join(', ');
    console.warn(
      `[warn] recommendations : ${skippedUnknownProduct} couple(s) ignoré(s) — produit_code_kli absent du catalogue de la session (${codeDetails}). Import catalogue avant recommandations.`,
    );
  }
  if (skippedUnknownExhibitor > 0) {
    const names = [...skippedExhibitorNames].sort().join(' ; ');
    console.warn(
      `[warn] recommendations : ${skippedUnknownExhibitor} couple(s) ignoré(s) — compte exposant absent de la base (importer exposants_cible avant) (${skippedExhibitorNames.size} nom(s) : ${names}).`,
    );
  }

  if (importedCount === 0 && aggregated.size > 0) {
    throw new Error(
      'Aucune recommandation importée : vérifier le catalogue de la session et l’ordre d’import (catalogue puis exposants puis recommandations).',
    );
  }

  await prisma.productScoreGeneration.update({
    where: { id: generationId },
    data: {
      recommendationCount: importedCount,
      exhibitorCount: importedExhibitorIds.size,
    },
  });

  console.log(
    `OK : recommandations exposant×produit importées (${importedCount} lignes, génération ${generationId}).`,
  );

  return {
    generationId,
    recommendationCount: importedCount,
    exhibitorCount: importedExhibitorIds.size,
  };
}
