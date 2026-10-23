import type { PrismaClient } from '@prisma/client';
import type { ImportReport } from '../lib/import-report';

/**
 * @deprecated Remplacé par importExhibitorsCibleFromCsv (exposants_cible.csv généré).
 */
export function importExhibitorsListFromDefaultCsv(
  _prisma: PrismaClient,
  _dryRun: boolean,
  _report: ImportReport,
): Promise<void> {
  throw new Error(
    'importExhibitorsListFromDefaultCsv est obsolète — utiliser exposants_cible.csv (génération vas_recommender).',
  );
}
