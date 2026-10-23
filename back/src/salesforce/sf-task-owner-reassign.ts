import {
  resolveSalesforceTaskOwnerEmail,
  type ExhibitorForSalesforceTaskOwner,
} from '../lib/exhibitor-salesforce-owner';

/**
 * Reassignment of existing VAS Salesforce tasks after the agency flag fix (issue #60).
 *
 * Until #60, `managedByAgency` was true as soon as a secondary salesperson existed, so a
 * task of a Comexposium-owned account went to the secondary. The flag is fixed at import
 * time; this module finds the tasks created under the old rule and moves their
 * `OwnerId` (and nothing else) to the owner the current rule expects.
 *
 * The expected owner is derived from the owner email domain, never from the stored
 * flag: accounts that dropped out of the import file keep a stale flag forever, and
 * their tasks must be fixed too.
 *
 * Safety rule: a task is only moved when its current Salesforce owner is still the one
 * the OLD rule picked. A task someone reassigned by hand in Salesforce is reported
 * (`skipped_owner_changed`) and left alone.
 */

export type ExhibitorForOwnerReassign = ExhibitorForSalesforceTaskOwner;

/** Owner emails under the current rule and under the pre-#60 rule. */
export type OwnerEmailPair = {
  expectedEmail: string;
  legacyEmail: string;
};

/**
 * Returns the expected and legacy owner emails when they differ, `null` otherwise.
 * Current rule: agency only when the owner email is outside `@comexposium.com` (the
 * stored `managedByAgency` is ignored, it may predate the fix).
 * Legacy rule: the account counted as agency-managed as soon as a secondary existed.
 */
export function computeOwnerEmailPair(
  exhibitor: ExhibitorForOwnerReassign,
): OwnerEmailPair | null {
  const expectedEmail = resolveSalesforceTaskOwnerEmail({
    opportunityOwnerEmail: exhibitor.opportunityOwnerEmail,
    salesRepEmail: exhibitor.salesRepEmail,
    primarySalespersonEmail: exhibitor.salesperson?.email ?? null,
    secondarySalespersonEmail: exhibitor.secondarySalesperson?.email ?? null,
  });
  const legacyEmail = resolveSalesforceTaskOwnerEmail({
    opportunityOwnerEmail: exhibitor.opportunityOwnerEmail,
    salesRepEmail: exhibitor.salesRepEmail,
    managedByAgency:
      exhibitor.managedByAgency === true ||
      exhibitor.secondarySalesperson != null,
    primarySalespersonEmail: exhibitor.salesperson?.email ?? null,
    secondarySalespersonEmail: exhibitor.secondarySalesperson?.email ?? null,
  });
  if (!expectedEmail || !legacyEmail || expectedEmail === legacyEmail) {
    return null;
  }
  return { expectedEmail, legacyEmail };
}

export type OwnerReassignCandidate = OwnerEmailPair & {
  sessionId: string;
  dataLakeSessionLabel: string;
  exhibitorId: string;
  sfAccountId: string | null;
  companyName: string;
  sfTaskId: string;
};

export type OwnerReassignStatus =
  | 'to_update'
  | 'updated'
  | 'error'
  | 'already_ok'
  | 'skipped_owner_changed'
  | 'owner_unresolved'
  | 'task_not_found';

export type OwnerReassignReportRow = OwnerReassignCandidate & {
  currentOwnerId: string | null;
  currentOwnerName: string | null;
  currentOwnerEmail: string | null;
  newOwnerId: string | null;
  status: OwnerReassignStatus;
  detail: string;
};

export type CurrentTaskOwner = {
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
};

export type OwnerReassignPort = {
  /** Current owner per task id; ids absent from Salesforce are absent from the map. */
  getTaskOwners(ids: string[]): Promise<Map<string, CurrentTaskOwner>>;
  /** Salesforce user id for an email, resolved as at task creation. */
  resolveUserId(
    email: string,
    dataLakeSessionLabel: string,
  ): Promise<string | null>;
  /** Writes `OwnerId` only, one batch (at most `batchSize` rows). */
  updateTaskOwners(updates: Array<{ id: string; ownerId: string }>): Promise<
    Array<{
      id: string;
      success: boolean;
      errors?: Array<{ message?: string }>;
    }>
  >;
};

export type OwnerReassignOptions = {
  apply: boolean;
  /** Salesforce caps composite calls at 200 records. */
  batchSize?: number;
  log?: (line: string) => void;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Plans (and with `apply`, performs) the reassignment. Never throws for one task: a
 * read or write failure is recorded on the affected rows and the run goes on.
 */
export async function reassignSalesforceTaskOwners(
  port: OwnerReassignPort,
  candidates: OwnerReassignCandidate[],
  options: OwnerReassignOptions,
): Promise<OwnerReassignReportRow[]> {
  const batchSize = Math.min(Math.max(options.batchSize ?? 200, 1), 200);
  const log = options.log ?? (() => undefined);
  const rows: OwnerReassignReportRow[] = [];

  // Email → user id cache, keyed per data lake session (the lake lookup is per session).
  const userIdCache = new Map<string, string | null>();
  const resolveUserId = async (
    email: string,
    label: string,
  ): Promise<string | null> => {
    const key = `${label}\u0000${email}`;
    if (!userIdCache.has(key)) {
      try {
        userIdCache.set(key, await port.resolveUserId(email, label));
      } catch (error) {
        log(`! résolution utilisateur ${email} : ${errorMessage(error)}`);
        userIdCache.set(key, null);
      }
    }
    return userIdCache.get(key) ?? null;
  };

  for (const batch of chunk(candidates, batchSize)) {
    let owners: Map<string, CurrentTaskOwner>;
    try {
      owners = await port.getTaskOwners(batch.map((c) => c.sfTaskId));
    } catch (error) {
      const detail = `lecture Salesforce échouée : ${errorMessage(error)}`;
      log(`! lot de ${batch.length} tâche(s) : ${detail}`);
      for (const c of batch) {
        rows.push({
          ...c,
          currentOwnerId: null,
          currentOwnerName: null,
          currentOwnerEmail: null,
          newOwnerId: null,
          status: 'error',
          detail,
        });
      }
      continue;
    }

    const batchRows: OwnerReassignReportRow[] = [];
    for (const c of batch) {
      const current = owners.get(c.sfTaskId);
      const base = {
        ...c,
        currentOwnerId: current?.ownerId ?? null,
        currentOwnerName: current?.ownerName ?? null,
        currentOwnerEmail: current?.ownerEmail ?? null,
      };
      if (!current) {
        batchRows.push({
          ...base,
          newOwnerId: null,
          status: 'task_not_found',
          detail: 'tâche introuvable dans Salesforce',
        });
        continue;
      }
      const newOwnerId = await resolveUserId(
        c.expectedEmail,
        c.dataLakeSessionLabel,
      );
      if (!newOwnerId) {
        batchRows.push({
          ...base,
          newOwnerId: null,
          status: 'owner_unresolved',
          detail: `utilisateur Salesforce actif introuvable pour ${c.expectedEmail}`,
        });
        continue;
      }
      if (current.ownerId === newOwnerId) {
        batchRows.push({
          ...base,
          newOwnerId,
          status: 'already_ok',
          detail: '',
        });
        continue;
      }
      const legacyOwnerId = await resolveUserId(
        c.legacyEmail,
        c.dataLakeSessionLabel,
      );
      if (!legacyOwnerId || current.ownerId !== legacyOwnerId) {
        batchRows.push({
          ...base,
          newOwnerId,
          status: 'skipped_owner_changed',
          detail: `propriétaire actuel différent de l’ancienne règle (${c.legacyEmail}) : modifié à la main, non touché`,
        });
        continue;
      }
      batchRows.push({ ...base, newOwnerId, status: 'to_update', detail: '' });
    }

    const toUpdate = batchRows.filter((r) => r.status === 'to_update');
    if (options.apply && toUpdate.length > 0) {
      try {
        const results = await port.updateTaskOwners(
          toUpdate.map((r) => ({
            id: r.sfTaskId,
            ownerId: r.newOwnerId as string,
          })),
        );
        // composite/sobjects returns results in request order; match by id when present.
        const byId = new Map(results.map((res) => [res.id, res]));
        toUpdate.forEach((r, i) => {
          const res = byId.get(r.sfTaskId) ?? results[i];
          if (res?.success) {
            r.status = 'updated';
          } else {
            r.status = 'error';
            r.detail =
              res?.errors
                ?.map((e) => e.message)
                .filter(Boolean)
                .join(' | ') || 'échec Salesforce sans message';
          }
        });
      } catch (error) {
        const detail = `écriture Salesforce échouée : ${errorMessage(error)}`;
        log(`! lot de ${toUpdate.length} réattribution(s) : ${detail}`);
        for (const r of toUpdate) {
          r.status = 'error';
          r.detail = detail;
        }
      }
    }

    rows.push(...batchRows);
    log(`… ${rows.length}/${candidates.length} tâche(s) examinée(s)`);
  }

  return rows;
}

/** Rows worth sharing: everything except tasks already on the right owner. */
export function reportRowsToShare(
  rows: OwnerReassignReportRow[],
): OwnerReassignReportRow[] {
  return rows.filter((r) => r.status !== 'already_ok');
}

/**
 * Quotes a CSV cell and neutralises spreadsheet formulas: a company name starting
 * with `=`, `+`, `-`, `@`, tab or CR would otherwise run as a formula in Excel.
 */
export function csvCell(value: string | null | undefined): string {
  let v = value ?? '';
  if (/^[=+\-@\t\r]/.test(v)) {
    v = `'${v}`;
  }
  return /[",;\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export const OWNER_REASSIGN_CSV_HEADER = [
  'session',
  'compte',
  'sfAccountId',
  'sfTaskId',
  'ancienOwnerEmail',
  'ancienOwnerNom',
  'ancienOwnerId',
  'nouvelOwnerEmail',
  'nouvelOwnerId',
  'statut',
  'detail',
];

export function ownerReassignRowsToCsv(rows: OwnerReassignReportRow[]): string {
  const lines = rows.map((r) =>
    [
      r.sessionId,
      r.companyName,
      r.sfAccountId,
      r.sfTaskId,
      r.currentOwnerEmail,
      r.currentOwnerName,
      r.currentOwnerId,
      r.expectedEmail,
      r.newOwnerId,
      r.status,
      r.detail,
    ]
      .map(csvCell)
      .join(','),
  );
  return [OWNER_REASSIGN_CSV_HEADER.join(','), ...lines].join('\n') + '\n';
}

export function summarizeOwnerReassign(
  rows: OwnerReassignReportRow[],
): Record<OwnerReassignStatus, number> {
  const summary: Record<OwnerReassignStatus, number> = {
    to_update: 0,
    updated: 0,
    error: 0,
    already_ok: 0,
    skipped_owner_changed: 0,
    owner_unresolved: 0,
    task_not_found: 0,
  };
  for (const r of rows) {
    summary[r.status] += 1;
  }
  return summary;
}

/** Minimal RFC 4180 reader for the report written by {@link ownerReassignRowsToCsv}. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.length > 0));
}

/** Undoes the formula guard of {@link csvCell} (`'=…` → `=…`). */
function uncsvCell(value: string): string {
  return /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;
}

export type OwnerRevertPlan = {
  candidates: OwnerReassignCandidate[];
  /** Owner key (email, or Salesforce id when the email is missing) → user id. */
  userIds: Map<string, string>;
  /** Report lines left aside (not `updated`, or malformed ids). */
  ignored: number;
};

/**
 * Builds the revert of an `--apply` run from its CSV report: every `updated` task goes
 * back to its former owner. The candidates are fed to {@link reassignSalesforceTaskOwners}
 * with the roles swapped (former owner = expected, owner we set = legacy), so a task is
 * only moved back while it still sits with the owner we set; a task reassigned by hand
 * since then is reported `skipped_owner_changed` and left alone. User ids come from the
 * report itself, nothing is re-resolved.
 */
export function buildOwnerRevertPlan(
  csvText: string,
  isSalesforceId: (id: string) => boolean,
): OwnerRevertPlan {
  const [header, ...lines] = parseCsv(csvText);
  if (
    !header ||
    OWNER_REASSIGN_CSV_HEADER.some((col, i) => header[i]?.trim() !== col)
  ) {
    throw new Error(
      'Le fichier ne ressemble pas à un rapport task:reassign-owners (en-tête inattendu).',
    );
  }
  const col = (name: string) => OWNER_REASSIGN_CSV_HEADER.indexOf(name);
  const candidates: OwnerReassignCandidate[] = [];
  const userIds = new Map<string, string>();
  let ignored = 0;
  for (const line of lines) {
    const get = (name: string) => uncsvCell(line[col(name)] ?? '').trim();
    const sfTaskId = get('sfTaskId');
    const formerId = get('ancienOwnerId');
    const setId = get('nouvelOwnerId');
    if (
      get('statut') !== 'updated' ||
      !isSalesforceId(sfTaskId) ||
      !isSalesforceId(formerId) ||
      !isSalesforceId(setId)
    ) {
      ignored++;
      continue;
    }
    const formerKey = get('ancienOwnerEmail').toLowerCase() || formerId;
    const setKey = get('nouvelOwnerEmail').toLowerCase() || setId;
    if (userIds.get(formerKey) && userIds.get(formerKey) !== formerId) {
      throw new Error(
        `Deux identifiants Salesforce pour ${formerKey} dans le rapport.`,
      );
    }
    if (userIds.get(setKey) && userIds.get(setKey) !== setId) {
      throw new Error(
        `Deux identifiants Salesforce pour ${setKey} dans le rapport.`,
      );
    }
    userIds.set(formerKey, formerId);
    userIds.set(setKey, setId);
    candidates.push({
      sessionId: get('session'),
      dataLakeSessionLabel: '',
      exhibitorId: '',
      sfAccountId: get('sfAccountId') || null,
      companyName: get('compte'),
      sfTaskId,
      expectedEmail: formerKey,
      legacyEmail: setKey,
    });
  }
  return { candidates, userIds, ignored };
}
