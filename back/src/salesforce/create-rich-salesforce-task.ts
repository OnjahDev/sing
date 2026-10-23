import type { Exhibitor, ExhibitorPrio } from '@prisma/client';
import { buildRecommendedProductsDescriptionHtml } from '../recommended-products/recommended-products-description-html';
import { buildRecommendedProductsDescriptionPlainText } from '../recommended-products/recommended-products-description-plain-text';
import type { ExhibitorCatalogService } from '../graphql-api/exhibitor-catalog.service';
import type { ExhibitorScoredProductService } from '../graphql-api/exhibitor-scored-product.service';
import type { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import {
  defaultSessionIdFromEnv,
  defaultSessionLabelFromEnv,
} from '../lib/current-datalake-session';
import {
  authenticateSalesforce,
  querySalesforceUserIdByEmail,
} from './salesforce-auth.service';
import {
  buildVasExhibitorCatalogueUrl,
  parseSalesforceConfig,
  resolveVasAppPublicUrl,
} from './salesforce.config';
import { createSalesforceTask } from './salesforce-task.service';
import { resolveTaskRecordTypeId } from './salesforce-task-record-type';

export type CreateRichSalesforceTaskParams = {
  exhibitorCompanyName: string;
  salesRepEmail: string;
  /** Label lake pour résolution SF/datalake (optionnel). */
  dataLakeSession?: string;
  sessionId?: string;
  locale?: 'fr' | 'en';
  dryRun?: boolean;
  productScoreGenerationId?: string;
};

export type CreateRichSalesforceTaskResult = {
  taskId: string | null;
  ownerId: string;
  whatId: string;
  descriptionHtml: string;
  descriptionPlainText: string;
  catalogueVasUrl: string | null;
  productCount: number;
  exhibitorId: string;
  dryRun: boolean;
};

export type CreateRichSalesforceTaskDeps = {
  exhibitors: Pick<ExhibitorCatalogService, 'findByCompanyName'>;
  scored: Pick<ExhibitorScoredProductService, 'listAllForExhibitor'>;
  datalake: Pick<
    DatalakeSqlService,
    | 'getSalesforceUserIdByEmail'
    | 'getSalesforceAccountIdByCompanyName'
    | 'getSalesforceOpportunityIdByCompanyName'
  >;
  loadExhibitorPrio: (
    companyName: string,
    sessionId: string,
  ) => Promise<ExhibitorPrio | null>;
  fetchImpl?: typeof fetch;
};

async function resolveOwnerId(
  deps: CreateRichSalesforceTaskDeps,
  salesRepEmail: string,
  session: string,
  sfSession: Awaited<ReturnType<typeof authenticateSalesforce>> | null,
): Promise<string> {
  const fromLake = await deps.datalake.getSalesforceUserIdByEmail(
    salesRepEmail,
    session,
  );
  if (fromLake) {
    return fromLake;
  }
  if (sfSession) {
    const fromSf = await querySalesforceUserIdByEmail(
      sfSession,
      salesRepEmail,
      deps.fetchImpl,
    );
    if (fromSf) {
      return fromSf;
    }
  }
  throw new Error(
    `Impossible de résoudre l’identifiant Salesforce du commercial « ${salesRepEmail} » ` +
      `(datalake session « ${session} » + repli prospection + SOQL User). ` +
      'Vérifier l’email, la session (--session / COMEXPOSIUM_CURRENT_SESSION) ou les données lake.',
  );
}

export async function createRichSalesforceTask(
  deps: CreateRichSalesforceTaskDeps,
  params: CreateRichSalesforceTaskParams,
): Promise<CreateRichSalesforceTaskResult> {
  const sessionId = params.sessionId?.trim() || defaultSessionIdFromEnv();
  const exhibitor: Exhibitor = await deps.exhibitors.findByCompanyName(
    params.exhibitorCompanyName,
    sessionId,
  );
  const session =
    params.dataLakeSession?.trim() || defaultSessionLabelFromEnv();
  const locale = params.locale ?? 'fr';
  const dryRun = params.dryRun === true;

  const { edges, maxScore } = await deps.scored.listAllForExhibitor({
    sessionId,
    exhibitorId: exhibitor.id,
    productScoreGenerationId: params.productScoreGenerationId,
  });
  if (edges.length === 0) {
    throw new Error(
      `Aucun produit recommandé pour l’exposant « ${exhibitor.companyName} »`,
    );
  }

  const productInputs = edges.map((e) => ({
    productId: e.product.id,
    score: e.score,
    nameFr: e.product.nameFr,
    nameEn: e.product.nameEn,
  }));
  const descriptionParams = {
    exhibitorCompanyName: exhibitor.companyName,
    salesRepEmail: params.salesRepEmail,
    locale,
    maxScore,
    products: productInputs,
  };
  const descriptionPlainText =
    buildRecommendedProductsDescriptionPlainText(descriptionParams);
  const descriptionHtml =
    buildRecommendedProductsDescriptionHtml(descriptionParams);

  const vasAppBase = resolveVasAppPublicUrl(process.env);
  const catalogueVasUrl = vasAppBase
    ? buildVasExhibitorCatalogueUrl(vasAppBase, exhibitor.id)
    : null;

  const sfConfig = dryRun ? null : parseSalesforceConfig(process.env);
  const sfSession =
    sfConfig && !dryRun
      ? await authenticateSalesforce(sfConfig, deps.fetchImpl)
      : null;

  const ownerId = dryRun
    ? ((await deps.datalake.getSalesforceUserIdByEmail(
        params.salesRepEmail,
        session,
      )) ??
      (sfSession
        ? await querySalesforceUserIdByEmail(
            sfSession,
            params.salesRepEmail,
            deps.fetchImpl,
          )
        : null) ??
      'DRY_RUN_OWNER_ID')
    : await resolveOwnerId(deps, params.salesRepEmail, session, sfSession);

  if (!dryRun && !sfConfig) {
    throw new Error(
      'Configuration Salesforce incomplète (SF_LOGIN_URL, SF_CLIENT_ID, SF_USERNAME, SF_PRIVATE_KEY_PATH).',
    );
  }

  const subject =
    locale === 'en'
      ? `VAS — Recommended products — ${exhibitor.companyName}`
      : `VAS — Produits recommandés — ${exhibitor.companyName}`;

  const sfOpportunityId =
    exhibitor.sfOpportunityId?.trim() ||
    (await deps.datalake.getSalesforceOpportunityIdByCompanyName(
      exhibitor.companyName,
      session,
    )) ||
    null;

  const exhibitorPrio = await deps.loadExhibitorPrio(
    exhibitor.companyName,
    sessionId,
  );

  let taskId: string | null = null;
  if (!dryRun && sfSession && sfConfig) {
    const recordTypeId = await resolveTaskRecordTypeId(
      sfSession,
      sfConfig,
      deps.fetchImpl,
    );
    taskId = await createSalesforceTask(
      sfSession,
      {
        ownerId,
        recordTypeId,
        subject,
        // Description (« Commentaires ») volontairement non transmise : laissée à
        // la saisie du commercial.
        catalogueVasUrl: catalogueVasUrl ?? undefined,
        // WhatId = opportunité (006…) ; omis si non résolue (pas de repli compte).
        whatId: sfOpportunityId ?? undefined,
        exhibitorPrio,
      },
      deps.fetchImpl,
    );
  }

  return {
    taskId,
    ownerId,
    whatId: sfOpportunityId ?? '',
    descriptionHtml,
    descriptionPlainText,
    catalogueVasUrl,
    productCount: edges.length,
    exhibitorId: exhibitor.id,
    dryRun,
  };
}
