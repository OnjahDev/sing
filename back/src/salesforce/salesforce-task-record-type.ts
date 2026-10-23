import type { SalesforceConfig } from './salesforce.config';
import type { SalesforceSession } from './salesforce-auth.service';

export async function resolveTaskRecordTypeId(
  session: SalesforceSession,
  config: Pick<SalesforceConfig, 'taskRecordTypeId' | 'taskRecordTypeName'>,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (config.taskRecordTypeId) {
    return config.taskRecordTypeId;
  }

  const res = await fetchImpl(
    `${session.instanceUrl}/services/data/${session.apiVersion}/sobjects/Task/describe`,
    { headers: { Authorization: `Bearer ${session.accessToken}` } },
  );
  if (!res.ok) {
    throw new Error(
      `Impossible de décrire l’objet Task Salesforce (${res.status}).`,
    );
  }

  const describe = (await res.json()) as {
    recordTypeInfos?: Array<{
      name: string;
      recordTypeId: string;
      available: boolean;
    }>;
  };

  const available =
    describe.recordTypeInfos?.filter((rt) => rt.available) ?? [];
  const match =
    available.find(
      (rt) => rt.name.toLowerCase() === config.taskRecordTypeName.toLowerCase(),
    ) ?? available.find((rt) => rt.name === 'VAS');

  if (!match?.recordTypeId) {
    const names = available.map((rt) => rt.name).join(', ') || '(aucun)';
    throw new Error(
      `Aucun record type Task « ${config.taskRecordTypeName} » disponible (${names}). ` +
        'Définir SF_TASK_RECORD_TYPE_ID dans back/.env.',
    );
  }

  return match.recordTypeId;
}
