import fs from 'node:fs';
import path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { PrismaService } from '../prisma/prisma.service';
import { ImportReport } from '../lib/import-report';
import {
  importGeneratedCatalogFromCsv,
  resolveGeneratedCatalogCsvPath,
} from '../data-import/generated-catalog-import';
import { importExhibitorRecommendationsFromCsv } from '../data-import/recommendations-import';
import { importPrioExposantsFromCsv } from '../data-import/prio-exposants-import';
import { importExhibitorsCibleFromGeneration } from '../data-import/exhibitors-cible-import';
import {
  enrichProductsKlipsoQteMaxi,
  enrichSessionKlipsoContext,
} from '../data-import/klipso-guid-enrichment';
import {
  createDatalakeQueryRunner,
  type DatalakeQueryRunner,
} from '../datalake-sql/create-datalake-query-runner';
import { RECO_IMPORT_PROGRESS } from './reco-progress.constants';

export type RecoImportSummary = {
  /** Génération de scores créée par l'import reco (null si aucune ligne). */
  generationId: string | null;
  recommendationCount: number;
  exhibitorCount: number;
  /** Produits upsertés depuis catalogue_vas_26.csv (0 si catalogue absent). */
  productCount: number;
};

/** Progression de la phase d'import en base (libellé + pourcentage 0-100). */
export type RecoImportProgress = { phase: string; percent: number };
export type RecoImportProgressFn = (
  progress: RecoImportProgress,
) => void | Promise<void>;

/**
 * Importe catalogue généré + exposants (dont GUID Klipso depuis exposants_cible.csv)
 * + priorisation + recommandations depuis une génération moteur.
 */
@Injectable()
export class RecoImportService {
  private readonly logger = new Logger(RecoImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async importFromDir(
    processedDir: string,
    cataloguePath?: string | null,
    sessionId = defaultSessionIdFromEnv(),
    onProgress?: RecoImportProgressFn,
  ): Promise<RecoImportSummary> {
    const report = new ImportReport();
    const prioCsv = path.join(processedDir, 'priorisation.csv');
    const recoCsv = path.join(processedDir, 'recommendations.csv');
    this.logger.log(`Import reco depuis ${processedDir}`);

    let productCount = 0;
    const catalogCsv = resolveGeneratedCatalogCsvPath(
      processedDir,
      cataloguePath,
    );

    // Contexte Klipso résolu AVANT le catalogue : l'import produits lit
    // `session.klipsoDevise` pour renseigner `Product.currency`. Dans l'autre ordre, un
    // salon facturé en USD (Vinexpo Americas) importerait son premier catalogue en EUR.
    await this.withDatalake('Contexte session Klipso', async (datalake) => {
      const refreshed = await enrichSessionKlipsoContext(
        this.prisma,
        datalake,
        sessionId,
      );
      if (refreshed) {
        this.logger.log(
          'Contexte session Klipso rafraîchi (klipsoInstance / gaiaEventId / devise depuis datalake).',
        );
      } else {
        this.logger.warn(
          `Contexte session Klipso introuvable dans le datalake pour la session ${sessionId}.`,
        );
      }
    });

    await onProgress?.({
      phase: 'Import du catalogue produit',
      percent: RECO_IMPORT_PROGRESS.CATALOGUE,
    });
    if (catalogCsv && fs.existsSync(catalogCsv)) {
      const catalog = await importGeneratedCatalogFromCsv(
        this.prisma,
        false,
        report,
        catalogCsv,
        sessionId,
      );
      productCount = catalog.productCount;
      this.logger.log(
        `Catalogue importé : ${productCount} produit(s) depuis ${catalogCsv}`,
      );
    } else if (catalogCsv) {
      this.logger.warn(
        `Catalogue généré introuvable (${catalogCsv}) — import produits/stocks ignoré.`,
      );
    } else {
      this.logger.warn(
        'Aucun chemin catalogue — import produits/stocks ignoré.',
      );
    }

    await onProgress?.({
      phase: 'Import des exposants cible',
      percent: RECO_IMPORT_PROGRESS.EXHIBITORS,
    });
    const exhibitorsImported = await importExhibitorsCibleFromGeneration(
      this.prisma,
      false,
      report,
      processedDir,
      sessionId,
    );
    this.logger.log(
      `Exposants importés / mis à jour : ${exhibitorsImported} depuis exposants_cible.csv (génération vas_recommender)`,
    );

    // Plafonds `QteMaxi` : simple aide à la saisie côté panier — le contrôle bloquant
    // reste la lecture live du datalake au moment de l'export. Un échec ici ne doit donc
    // pas faire tomber le recalcul.
    await this.withDatalake('Quantités maximales Klipso', async (datalake) => {
      const qteMaxiUpdated = await enrichProductsKlipsoQteMaxi(
        this.prisma,
        datalake,
        sessionId,
      );
      this.logger.log(
        `Quantités maximales Klipso : ${qteMaxiUpdated} produit(s) mis à jour (QteMaxi).`,
      );
    });

    // Note : les groupes produits NE sont PAS (re)synchronisés ici. Ils sont
    // provisionnés par l'étape dédiée `groups` (provisionGroupsForSession, source
    // catalogue datalake + enrichissement LLM). Découpler évite de relancer le LLM à
    // chaque recalcul de scores et supprime la redondance/incohérence de source.
    await onProgress?.({
      phase: 'Import des priorités exposants',
      percent: RECO_IMPORT_PROGRESS.PRIORITIES,
    });
    await importPrioExposantsFromCsv(
      this.prisma,
      false,
      report,
      prioCsv,
      sessionId,
    );
    await onProgress?.({
      phase: 'Import des recommandations',
      percent: RECO_IMPORT_PROGRESS.RECOMMENDATIONS_START,
    });
    const reco = await importExhibitorRecommendationsFromCsv(
      this.prisma,
      false,
      report,
      recoCsv,
      sessionId,
      async (done, totalRows) => {
        // L'import des recommandations domine le temps (jusqu'à ~1M couples) :
        // on étale sa progression sur la plage RECOMMENDATIONS_START→GROUPS_START
        // (au-delà = provisionnement des groupes).
        const { RECOMMENDATIONS_START, GROUPS_START } = RECO_IMPORT_PROGRESS;
        const span = GROUPS_START - RECOMMENDATIONS_START;
        const pct =
          totalRows > 0
            ? RECOMMENDATIONS_START + (done / totalRows) * span
            : RECOMMENDATIONS_START;
        await onProgress?.({
          phase: 'Import des recommandations',
          percent: pct,
        });
      },
    );

    const summary: RecoImportSummary = {
      generationId: reco?.generationId ?? null,
      recommendationCount: reco?.recommendationCount ?? 0,
      exhibitorCount: reco?.exhibitorCount ?? 0,
      productCount,
    };
    this.logger.log(
      `Import terminé : génération=${summary.generationId} produits=${productCount} ` +
        `reco=${summary.recommendationCount} exposants=${summary.exhibitorCount}`,
    );
    return summary;
  }

  /**
   * Exécute une étape d'enrichissement datalake sans jamais faire tomber l'import :
   * datalake non configuré ou requête en échec → avertissement, l'import continue.
   * Le pool est fermé dans tous les cas.
   */
  private async withDatalake(
    label: string,
    run: (datalake: DatalakeQueryRunner) => Promise<void>,
  ): Promise<void> {
    const datalake = await createDatalakeQueryRunner();
    if (!datalake) {
      this.logger.warn(
        `${label} ignoré (DATALAKE_SQL_* non configuré côté back).`,
      );
      return;
    }
    try {
      await run(datalake);
    } catch (error) {
      this.logger.warn(`${label} : étape ignorée (${formatError(error)}).`);
    } finally {
      await datalake.close();
    }
  }
}

/** Message lisible d'une erreur, quel que soit son type. */
function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
