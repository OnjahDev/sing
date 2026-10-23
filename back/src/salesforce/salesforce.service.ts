import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { createSign } from 'node:crypto';
import { parseSalesforceConfig } from './salesforce.config';
import { assertSalesforceWriteAllowed } from './sf-write-guard';
import { buildSalesforceUserIdByEmailSoql } from './salesforce-auth.service';

const JWT_BEARER_GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

type OAuthTokenResponse = {
  access_token: string;
  instance_url: string;
  token_type?: string;
  issued_at?: string;
};

type SalesforceCreateResponse = {
  id: string;
  success: boolean;
  errors?: Array<{ message: string; statusCode?: string }>;
};

// `Panier_VAS_en_cours__c` et `Produits_VAS_proposes__c` sont volontairement
// absents : ces champs ne doivent pas être alimentés par le process (saisie SF).
export type SalesforceTaskVasCustomFields = {
  Statut_VAS__c?: string;
  Score__c?: number;
  Potentiel_VAS__c?: number;
  CA_VAS_Y__c?: number;
  CA_VAS_Y_1__c?: number;
  Catalogue_VAS__c?: string;
};

export type SalesforceTaskInput = {
  Subject: string;
  Status?: string;
  Priority?: string;
  Description?: string;
  RecordTypeId?: string;
  WhatId?: string;
  WhoId?: string;
  OwnerId?: string;
} & SalesforceTaskVasCustomFields;

export type SalesforceTaskUpdateInput = Partial<
  Pick<
    SalesforceTaskInput,
    | 'Subject'
    | 'Description'
    | 'Status'
    | 'Priority'
    | 'OwnerId'
    | 'WhatId'
    | 'WhoId'
    | keyof SalesforceTaskVasCustomFields
  >
>;

export type SalesforceTaskRecord = {
  Id: string;
  Subject?: string;
  Description?: string;
  Status?: string;
  Priority?: string;
  RecordTypeId?: string;
  OwnerId?: string;
  WhatId?: string;
  WhoId?: string;
  /** Statut VAS commercial (picklist FR) — sync vers Exhibitor.sfStatus. */
  Statut_VAS__c?: string;
  CreatedDate?: string;
  LastModifiedDate?: string;
  [key: string]: unknown;
};

export type SalesforceTaskCreateResult = {
  id: string;
  success: boolean;
};

export type SalesforceTaskMutationResult = {
  success: boolean;
};

/**
 * Vue allégée d'une tâche, pour inventorier avant suppression : `CreatedBy.Username`
 * porte la garde de provenance, `Status` / `Statut_VAS__c` disent si un commercial l'a
 * déjà travaillée.
 */
export type SalesforceTaskAuditRecord = {
  Id: string;
  Subject?: string | null;
  Status?: string | null;
  Statut_VAS__c?: string | null;
  CreatedDate?: string | null;
  CreatedBy?: { Username?: string | null } | null;
};

/** Current owner of a task (`Owner` is polymorphic: User or Queue). */
export type SalesforceTaskOwnerRecord = {
  Id: string;
  OwnerId?: string | null;
  Owner?: { Name?: string | null; Email?: string | null } | null;
};

/** 15 or 18 alphanumeric characters: the only shape interpolated into SOQL/URLs here. */
export function isSalesforceId(value: string): boolean {
  return /^[a-zA-Z0-9]{15}(?:[a-zA-Z0-9]{3})?$/.test(value);
}

export type SalesforceBulkDeleteResult = {
  id: string;
  success: boolean;
  errors?: Array<{ statusCode?: string; message?: string }>;
};

/** Salesforce plafonne `composite/sobjects` et les clauses `IN` à 200 enregistrements. */
export const SF_BULK_BATCH_SIZE = 200;

function chunkIds(ids: string[], size: number): string[][] {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    batches.push(ids.slice(i, i + size));
  }
  return batches;
}

type CachedSession = {
  accessToken: string;
  instanceUrl: string;
  expiresAt: number;
};

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input) : input;
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/u, '');
}

function signJwt(
  payload: Record<string, string | number>,
  privateKey: string,
): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

@Injectable()
export class SalesforceService {
  private readonly logger = new Logger(SalesforceService.name);
  private cachedSession: CachedSession | null = null;
  private resolvedApiVersion: string | null = null;
  private resolvedTaskRecordTypeId: string | null = null;

  private getConfig() {
    try {
      return parseSalesforceConfig(process.env);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Configuration Salesforce invalide.';
      throw new InternalServerErrorException(message);
    }
  }

  private taskResourceUrl(
    session: CachedSession,
    apiVersion: string,
    id?: string,
  ): string {
    const base = `${session.instanceUrl}/services/data/${apiVersion}/sobjects/Task`;
    return id ? `${base}/${encodeURIComponent(id)}` : `${base}/`;
  }

  /** Trace REST brute Salesforce, activée par `SF_HTTP_DEBUG=1` (debug fin). */
  private get sfHttpDebugEnabled(): boolean {
    const raw = process.env.SF_HTTP_DEBUG?.trim().toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'yes';
  }

  private static truncateForLog(body: unknown): string {
    if (body == null) {
      return '';
    }
    const s =
      typeof body === 'string'
        ? body
        : body instanceof URLSearchParams
          ? body.toString()
          : JSON.stringify(body);
    const max = 4000;
    return s.length > max ? `${s.slice(0, max)}… (${s.length} chars)` : s;
  }

  private logSfHttpRequest(
    operation: string,
    method: string | undefined,
    url: string,
    body: BodyInit | null | undefined,
  ): void {
    if (!this.sfHttpDebugEnabled) {
      return;
    }
    // console (et non logger.debug) : doit sortir même hors niveau debug / en CLI.
    console.log(
      `[SF HTTP] → ${method ?? 'GET'} (${operation}) ${url}` +
        (body
          ? ` body=${SalesforceService.truncateForLog(body as unknown)}`
          : ''),
    );
  }

  private logSfHttpResponse(
    operation: string,
    status: number,
    text: string,
  ): void {
    if (!this.sfHttpDebugEnabled) {
      return;
    }
    console.log(
      `[SF HTTP] ← ${status} (${operation}) ${SalesforceService.truncateForLog(text)}`,
    );
  }

  private async sfJson<T>(
    session: CachedSession,
    url: string,
    init: RequestInit,
    operation: string,
  ): Promise<T> {
    this.logSfHttpRequest(operation, init.method, url, init.body);
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });

    const text = await res.text();
    this.logSfHttpResponse(operation, res.status, text);
    if (!res.ok) {
      this.logger.warn(`Salesforce ${operation} failed: ${res.status} ${text}`);
      if (res.status === 404) {
        throw new BadGatewayException(
          `Tâche Salesforce introuvable ou inaccessible (404) : ${text}`,
        );
      }
      throw new BadGatewayException(
        res.status === 403
          ? `Opération « ${operation} » refusée sur Task. Vérifier les droits de l’utilisateur d’intégration.`
          : `Échec ${operation} Task (${res.status}) : ${text}`,
      );
    }

    if (!text) {
      return undefined as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new BadGatewayException(
        `Réponse Salesforce invalide lors de ${operation}.`,
      );
    }
  }

  private async fetchAccessToken(): Promise<CachedSession> {
    const now = Date.now();
    const bufferMs = 60_000;
    if (this.cachedSession && this.cachedSession.expiresAt > now + bufferMs) {
      return this.cachedSession;
    }

    const { loginUrl, clientId, username, privateKey } = this.getConfig();
    const exp = Math.floor(now / 1000) + 180;
    const assertion = signJwt(
      {
        iss: clientId,
        sub: username,
        aud: loginUrl,
        exp,
      },
      privateKey,
    );

    const body = new URLSearchParams({
      grant_type: JWT_BEARER_GRANT,
      assertion,
    });

    const tokenUrl = `${loginUrl}/services/oauth2/token`;
    const res = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const text = await res.text();
    if (!res.ok) {
      this.logger.warn(`Salesforce OAuth JWT failed: ${res.status} ${text}`);
      let sfDetail = '';
      let sfError = '';
      try {
        const err = JSON.parse(text) as {
          error?: string;
          error_description?: string;
        };
        sfError = err.error ?? '';
        sfDetail = err.error_description ?? err.error ?? '';
      } catch {
        sfDetail = text;
      }
      if (sfDetail.includes("hasn't approved this consumer")) {
        throw new BadGatewayException(
          'L’utilisateur d’intégration n’est pas pré-autorisé sur la Connected App Salesforce. ' +
            'Côté admin SF : Connected App → Manage → Edit policies → ' +
            '« Permitted Users : Admin approved users are pre-authorized », puis assigner l’utilisateur ' +
            `( ${this.getConfig().username} ) via Permission Set ou Profile.`,
        );
      }
      if (
        sfDetail.includes('not admin approved to access this app') ||
        sfError === 'invalid_app_access'
      ) {
        throw new BadGatewayException(
          'L’utilisateur d’intégration n’est pas approuvé pour cette External Client App. ' +
            'Côté admin SF : app VAS Cockpit → onglet Stratégies → ' +
            'ajouter le nouveau Permission Set dans « Sélectionner des ensembles d’autorisations », ' +
            'vérifier l’affectation à vasintegration, puis enregistrer.',
        );
      }
      throw new BadGatewayException(
        res.status === 401
          ? 'Authentification Salesforce JWT refusée. Vérifier client_id, username, certificat/.pem et pré-autorisation sur la Connected App.'
          : `Impossible d’obtenir un jeton Salesforce (${res.status})${sfDetail ? ` : ${sfDetail}` : ''}.`,
      );
    }

    let json: OAuthTokenResponse;
    try {
      json = JSON.parse(text) as OAuthTokenResponse;
    } catch {
      throw new BadGatewayException('Réponse OAuth Salesforce invalide.');
    }

    if (!json.access_token || !json.instance_url) {
      throw new BadGatewayException('Réponse OAuth Salesforce incomplète.');
    }

    this.cachedSession = {
      accessToken: json.access_token,
      instanceUrl: json.instance_url.replace(/\/$/, ''),
      expiresAt: now + 120_000,
    };

    return this.cachedSession;
  }

  private async resolveApiVersion(session: CachedSession): Promise<string> {
    const configured = this.getConfig().apiVersion;
    if (configured) {
      return configured.startsWith('v') ? configured : `v${configured}`;
    }
    if (this.resolvedApiVersion) {
      return this.resolvedApiVersion;
    }

    const res = await fetch(`${session.instanceUrl}/services/data/`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    const text = await res.text();
    if (!res.ok) {
      throw new BadGatewayException(
        `Impossible de lister les versions API Salesforce (${res.status}).`,
      );
    }

    let versions: Array<{ url?: string; version?: string }>;
    try {
      versions = JSON.parse(text) as Array<{ url?: string; version?: string }>;
    } catch {
      throw new BadGatewayException(
        'Réponse versions API Salesforce invalide.',
      );
    }

    const latest = versions.at(-1);
    const resolved =
      latest?.url?.replace('/services/data/', '') ??
      (latest?.version ? `v${latest.version}` : null);
    if (!resolved) {
      throw new BadGatewayException(
        'Aucune version API Salesforce disponible.',
      );
    }

    this.resolvedApiVersion = resolved;
    this.logger.log(`Version API Salesforce auto-détectée : ${resolved}`);
    return resolved;
  }

  private async resolveTaskRecordTypeId(
    session: CachedSession,
    apiVersion: string,
  ): Promise<string> {
    const { taskRecordTypeId, taskRecordTypeName } = this.getConfig();
    if (taskRecordTypeId) {
      return taskRecordTypeId;
    }
    if (this.resolvedTaskRecordTypeId) {
      return this.resolvedTaskRecordTypeId;
    }

    const describe = await this.sfJson<{
      recordTypeInfos?: Array<{
        name: string;
        recordTypeId: string;
        available: boolean;
      }>;
    }>(
      session,
      `${session.instanceUrl}/services/data/${apiVersion}/sobjects/Task/describe`,
      { method: 'GET' },
      'describe Task',
    );

    const available =
      describe.recordTypeInfos?.filter((rt) => rt.available) ?? [];
    const match =
      available.find(
        (rt) => rt.name.toLowerCase() === taskRecordTypeName.toLowerCase(),
      ) ?? available.find((rt) => rt.name === 'VAS');

    if (!match?.recordTypeId) {
      const names = available.map((rt) => rt.name).join(', ') || '(aucun)';
      throw new BadGatewayException(
        `Aucun record type Task disponible pour « ${taskRecordTypeName} ». ` +
          `Types accessibles : ${names}. Définir SF_TASK_RECORD_TYPE_ID dans .env.`,
      );
    }

    this.resolvedTaskRecordTypeId = match.recordTypeId;
    this.logger.log(`Record type Task : ${match.name} (${match.recordTypeId})`);
    return match.recordTypeId;
  }

  private async explainTaskNotFound(
    session: CachedSession,
    apiVersion: string,
  ): Promise<string> {
    const res = await fetch(
      `${session.instanceUrl}/services/data/${apiVersion}/sobjects/`,
      { headers: { Authorization: `Bearer ${session.accessToken}` } },
    );
    if (!res.ok) {
      return (
        `L’objet Task est inaccessible (404) en ${apiVersion}. ` +
        'Vérifier SF_API_VERSION et les droits objet Task du Permission Set de l’utilisateur d’intégration.'
      );
    }

    const payload = (await res.json()) as {
      sobjects?: Array<{ name: string; createable?: boolean }>;
    };
    const task = payload.sobjects?.find((s) => s.name === 'Task');
    if (!task) {
      return (
        'L’objet Task n’apparaît pas dans l’API pour cet utilisateur. ' +
        'Côté admin SF : Permission Set → Accès aux activités (lecture / édition / suppression).'
      );
    }
    if (!task.createable) {
      return (
        'L’objet Task est visible mais non créable pour cet utilisateur. ' +
        'Accorder la permission Create sur Task dans le Permission Set.'
      );
    }
    return `L’objet Task a renvoyé 404 en ${apiVersion} malgré un accès apparent.`;
  }

  async getTask(id: string): Promise<SalesforceTaskRecord> {
    const trimmedId = id.trim();
    if (!trimmedId) {
      throw new BadRequestException('Identifiant de tâche Salesforce requis.');
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const record = await this.sfJson<SalesforceTaskRecord>(
      session,
      this.taskResourceUrl(session, apiVersion, trimmedId),
      { method: 'GET' },
      'lecture Task',
    );

    if (!record.Id) {
      throw new BadGatewayException(
        'Réponse Salesforce sans Id pour la tâche.',
      );
    }

    return record;
  }

  async updateTask(
    id: string,
    patch: SalesforceTaskUpdateInput,
  ): Promise<SalesforceTaskMutationResult> {
    assertSalesforceWriteAllowed('mise à jour Task');
    const trimmedId = id.trim();
    if (!trimmedId) {
      throw new BadRequestException('Identifiant de tâche Salesforce requis.');
    }

    const fields = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(fields).length === 0) {
      throw new BadRequestException(
        'Au moins un champ à modifier est requis (Subject, Description, Status, Priority, …).',
      );
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    await this.sfJson<void>(
      session,
      this.taskResourceUrl(session, apiVersion, trimmedId),
      { method: 'PATCH', body: JSON.stringify(fields) },
      'mise à jour Task',
    );

    return { success: true };
  }

  async deleteTask(id: string): Promise<SalesforceTaskMutationResult> {
    assertSalesforceWriteAllowed('suppression Task');
    const trimmedId = id.trim();
    if (!trimmedId) {
      throw new BadRequestException('Identifiant de tâche Salesforce requis.');
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    await this.sfJson<void>(
      session,
      this.taskResourceUrl(session, apiVersion, trimmedId),
      { method: 'DELETE' },
      'suppression Task',
    );

    return { success: true };
  }

  /**
   * Inventorie des tâches par lots de 200. Les IDs absentes de Salesforce (déjà supprimées
   * à la main) sont simplement absentes du résultat — c'est au reste de la suppression de
   * comparer avec la liste demandée.
   */
  async getTasksByIds(ids: string[]): Promise<SalesforceTaskAuditRecord[]> {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (unique.length === 0) {
      return [];
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const records: SalesforceTaskAuditRecord[] = [];

    for (const batch of chunkIds(unique, SF_BULK_BATCH_SIZE)) {
      const inClause = batch.map((id) => `'${id}'`).join(',');
      const soql =
        'SELECT Id, Subject, Status, Statut_VAS__c, CreatedDate, CreatedBy.Username ' +
        `FROM Task WHERE Id IN (${inClause})`;
      const page = await this.sfJson<{ records?: SalesforceTaskAuditRecord[] }>(
        session,
        `${session.instanceUrl}/services/data/${apiVersion}/query?q=${encodeURIComponent(soql)}`,
        { method: 'GET' },
        'inventaire Task',
      );
      records.push(...(page.records ?? []));
    }

    return records;
  }

  /**
   * Reads the current owner of tasks, 200 per SOQL query. Ids missing from Salesforce
   * are absent from the result. Only well-formed Salesforce ids reach the query.
   */
  async getTaskOwnersByIds(
    ids: string[],
  ): Promise<SalesforceTaskOwnerRecord[]> {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    const invalid = unique.filter((id) => !isSalesforceId(id));
    if (invalid.length > 0) {
      throw new BadRequestException(
        `Identifiant(s) de tâche Salesforce invalide(s) : ${invalid.slice(0, 5).join(', ')}`,
      );
    }
    if (unique.length === 0) {
      return [];
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const records: SalesforceTaskOwnerRecord[] = [];

    for (const batch of chunkIds(unique, SF_BULK_BATCH_SIZE)) {
      const inClause = batch.map((id) => `'${id}'`).join(',');
      const soql =
        'SELECT Id, OwnerId, Owner.Name, Owner.Email ' +
        `FROM Task WHERE Id IN (${inClause})`;
      const page = await this.sfJson<{ records?: SalesforceTaskOwnerRecord[] }>(
        session,
        `${session.instanceUrl}/services/data/${apiVersion}/query?q=${encodeURIComponent(soql)}`,
        { method: 'GET' },
        'lecture propriétaire Task',
      );
      records.push(...(page.records ?? []));
    }

    return records;
  }

  /** Active Salesforce user id for a business email (same SOQL as task creation). */
  async findActiveUserIdByEmail(email: string): Promise<string | null> {
    const normalized = email.trim();
    if (!normalized) {
      return null;
    }
    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const soql = buildSalesforceUserIdByEmailSoql(normalized);
    const page = await this.sfJson<{ records?: Array<{ Id?: string }> }>(
      session,
      `${session.instanceUrl}/services/data/${apiVersion}/query?q=${encodeURIComponent(soql)}`,
      { method: 'GET' },
      'lecture User',
    );
    return page.records?.[0]?.Id?.trim() || null;
  }

  /**
   * Changes ONLY the `OwnerId` of tasks, 200 per `composite/sobjects` call with
   * `allOrNone=false`: one rejected record does not roll back the others, and each
   * result is returned to the caller.
   */
  async updateTaskOwners(
    updates: Array<{ id: string; ownerId: string }>,
  ): Promise<SalesforceBulkDeleteResult[]> {
    assertSalesforceWriteAllowed('réattribution Task (lot)');
    const invalid = updates.filter(
      (u) => !isSalesforceId(u.id) || !isSalesforceId(u.ownerId),
    );
    if (invalid.length > 0) {
      throw new BadRequestException(
        'Identifiant Salesforce invalide dans la réattribution (tâche ou propriétaire).',
      );
    }
    if (updates.length === 0) {
      return [];
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const results: SalesforceBulkDeleteResult[] = [];

    for (let i = 0; i < updates.length; i += SF_BULK_BATCH_SIZE) {
      const batch = updates.slice(i, i + SF_BULK_BATCH_SIZE);
      const batchResults = await this.sfJson<SalesforceBulkDeleteResult[]>(
        session,
        `${session.instanceUrl}/services/data/${apiVersion}/composite/sobjects`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            allOrNone: false,
            records: batch.map((u) => ({
              attributes: { type: 'Task' },
              id: u.id,
              OwnerId: u.ownerId,
            })),
          }),
        },
        'réattribution Task (lot)',
      );
      results.push(...(batchResults ?? []));
    }

    return results;
  }

  /**
   * Supprime des tâches par lots de 200 (`composite/sobjects`).
   *
   * Le `deleteTask` unitaire ferait un appel REST par tâche : sur les volumes réels d'un
   * salon (6285 tâches pour GOURMET SELECTION 2027) ça dépasse l'heure, ici c'est une
   * trentaine d'appels. `allOrNone=false` : un échec isolé n'annule pas le lot, chaque
   * résultat est rendu à l'appelant qui décide quoi journaliser.
   */
  async deleteTasks(ids: string[]): Promise<SalesforceBulkDeleteResult[]> {
    assertSalesforceWriteAllowed('suppression Task (lot)');
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (unique.length === 0) {
      return [];
    }

    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const results: SalesforceBulkDeleteResult[] = [];

    for (const batch of chunkIds(unique, SF_BULK_BATCH_SIZE)) {
      const url =
        `${session.instanceUrl}/services/data/${apiVersion}/composite/sobjects` +
        `?ids=${batch.join(',')}&allOrNone=false`;
      const batchResults = await this.sfJson<SalesforceBulkDeleteResult[]>(
        session,
        url,
        { method: 'DELETE' },
        'suppression Task (lot)',
      );
      results.push(...(batchResults ?? []));
    }

    return results;
  }

  async createTask(
    input: SalesforceTaskInput,
  ): Promise<SalesforceTaskCreateResult> {
    assertSalesforceWriteAllowed('création Task');
    const session = await this.fetchAccessToken();
    const apiVersion = await this.resolveApiVersion(session);
    const recordTypeId = await this.resolveTaskRecordTypeId(
      session,
      apiVersion,
    );

    const payload: SalesforceTaskInput = {
      ...input,
      RecordTypeId: input.RecordTypeId ?? recordTypeId,
    };

    const createUrl = this.taskResourceUrl(session, apiVersion);
    const createBody = JSON.stringify(payload);
    this.logSfHttpRequest('création Task', 'POST', createUrl, createBody);
    const res = await fetch(createUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: createBody,
    });

    const text = await res.text();
    this.logSfHttpResponse('création Task', res.status, text);
    if (!res.ok) {
      this.logger.warn(`Salesforce Task create failed: ${res.status} ${text}`);
      if (res.status === 404) {
        const hint = await this.explainTaskNotFound(session, apiVersion);
        throw new BadGatewayException(hint);
      }
      if (res.status === 400 && text.includes('record type missing')) {
        throw new BadGatewayException(
          'Salesforce exige un RecordTypeId pour Task (libellé UI « Action »). ' +
            'Définir SF_TASK_RECORD_TYPE=VAS ou SF_TASK_RECORD_TYPE_ID dans back/.env.',
        );
      }
      throw new BadGatewayException(
        res.status === 403
          ? 'Création de tâche Salesforce refusée. Vérifier les droits Task de l’utilisateur d’intégration.'
          : `Échec création tâche Salesforce (${res.status}) : ${text}`,
      );
    }

    let json: SalesforceCreateResponse;
    try {
      json = JSON.parse(text) as SalesforceCreateResponse;
    } catch {
      throw new BadGatewayException(
        'Réponse Salesforce invalide lors de la création de tâche.',
      );
    }

    if (!json.success || !json.id) {
      const detail = json.errors?.map((e) => e.message).join('; ') || text;
      throw new BadGatewayException(
        `Salesforce n’a pas créé la tâche : ${detail}`,
      );
    }

    return { id: json.id, success: json.success };
  }

  async createTestTask(subject?: string): Promise<SalesforceTaskCreateResult> {
    const runId = `${Date.now()}`;
    return this.createTask({
      Subject: subject?.trim() || '[VAS] Tâche de test',
      Status: 'Not Started',
      Priority: 'Normal',
      Description: `Tâche de test créée par le backend VAS (${new Date().toISOString()}, run=${runId}).`,
    });
  }
}
