import type { ExhibitorPrio } from '@prisma/client';
import type { SalesforceSession } from './salesforce-auth.service';
import {
  buildSalesforceTaskVasCreatePayload,
  SF_TASK_STATUS_DEFAULT,
} from './salesforce-task-vas-fields';
import { assertSalesforceWriteAllowed } from './sf-write-guard';

export type CreateSalesforceTaskInput = {
  ownerId: string;
  recordTypeId: string;
  subject: string;
  /**
   * Task.Description (libellé « Commentaires » en FR) — NON alimentée par le
   * process : ce champ texte long reste à la saisie du commercial.
   * Conservée optionnelle pour d'éventuels usages ponctuels.
   */
  description?: string;
  /** Task.Catalogue_VAS__c — champ URL (255 car. max). */
  catalogueVasUrl?: string;
  /** Task.WhatId — lien vers l'opportunité Salesforce (006…). Omis si absent. */
  whatId?: string;
  /** Task.WhoId — lien vers le contact Salesforce (003…). Omis si absent. */
  whoId?: string;
  /** Priorisation exposant (ExhibitorPrio) — alimente Score, Potentiel, CA, Panier VAS. */
  exhibitorPrio?: ExhibitorPrio | null;
  activityDate?: string;
  status?: string;
  priority?: string;
};

type SalesforceApiError = {
  message?: string;
  errorCode?: string;
  /** Champs incriminés (ex. ["WhatId"] pour INVALID_CROSS_REFERENCE_KEY). */
  fields?: string[];
};

type CreateTaskResponse = {
  id?: string;
  success?: boolean;
  errors?: SalesforceApiError[];
};

function formatSalesforceTaskError(
  status: number,
  statusText: string,
  body: string,
): string {
  try {
    const parsed = JSON.parse(body) as
      | CreateTaskResponse
      | SalesforceApiError[];
    const errors = Array.isArray(parsed) ? parsed : (parsed.errors ?? []);
    const detail = errors
      .map((e) => {
        const msg = e.message || e.errorCode || '';
        const fields = e.fields?.length ? ` [${e.fields.join(', ')}]` : '';
        return `${msg}${fields}`.trim();
      })
      .filter(Boolean)
      .join('; ');
    if (detail) {
      return `${detail} (${status})`;
    }
  } catch {
    /* corps non JSON */
  }
  if (body.trim()) {
    return `${body.trim()} (${status})`;
  }
  return statusText || `HTTP ${status}`;
}

export async function createSalesforceTask(
  session: SalesforceSession,
  input: CreateSalesforceTaskInput,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  // Seconde couche d'écriture du projet, à côté de `SalesforceService` : la création de
  // tâche ne passe pas par le service Nest, elle a donc besoin de sa propre garde.
  assertSalesforceWriteAllowed('création Task');

  const url = `${session.instanceUrl}/services/data/${session.apiVersion}/sobjects/Task/`;
  const payload: Record<string, unknown> = {
    OwnerId: input.ownerId,
    RecordTypeId: input.recordTypeId,
    Subject: input.subject,
    Status: input.status ?? SF_TASK_STATUS_DEFAULT,
    Priority: input.priority ?? 'Normal',
  };

  const activityDate = input.activityDate?.trim();
  if (activityDate) {
    payload.ActivityDate = activityDate;
  }

  const description = input.description?.trim();
  if (description) {
    payload.Description = description;
  }

  const catalogueUrl = input.catalogueVasUrl?.trim();
  if (catalogueUrl) {
    if (catalogueUrl.length > 255) {
      throw new Error(
        `URL Catalogue VAS trop longue pour Salesforce (${catalogueUrl.length} > 255 caractères).`,
      );
    }
    payload.Catalogue_VAS__c = catalogueUrl;
  }

  const whatId = input.whatId?.trim();
  if (whatId) {
    payload.WhatId = whatId;
  }

  const whoId = input.whoId?.trim();
  if (whoId) {
    payload.WhoId = whoId;
  }

  Object.assign(
    payload,
    buildSalesforceTaskVasCreatePayload(input.exhibitorPrio),
  );

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let json: CreateTaskResponse = {};
  if (text) {
    try {
      json = JSON.parse(text) as CreateTaskResponse;
    } catch {
      json = {};
    }
  }

  if (!res.ok || !json.id) {
    throw new Error(
      `Création Task Salesforce échouée : ${formatSalesforceTaskError(res.status, res.statusText, text)}`,
    );
  }
  return json.id;
}
