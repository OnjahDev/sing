import { createSign } from 'node:crypto';
import type { SalesforceConfig } from './salesforce.config';

const JWT_BEARER_GRANT = 'urn:ietf:params:oauth:grant-type:jwt-bearer';

export type SalesforceSession = {
  accessToken: string;
  instanceUrl: string;
  apiVersion: string;
};

type TokenResponse = {
  access_token?: string;
  instance_url?: string;
  error?: string;
  error_description?: string;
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

async function resolveApiVersion(
  instanceUrl: string,
  accessToken: string,
  configured: string | null,
  fetchImpl: typeof fetch,
): Promise<string> {
  if (configured) {
    return configured.startsWith('v') ? configured : `v${configured}`;
  }

  const res = await fetchImpl(`${instanceUrl}/services/data/`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(
      `Impossible de lister les versions API Salesforce (${res.status}).`,
    );
  }

  const versions = (await res.json()) as Array<{
    url?: string;
    version?: string;
  }>;
  const latest = versions.at(-1);
  const resolved =
    latest?.url?.replace('/services/data/', '') ??
    (latest?.version ? `v${latest.version}` : null);
  if (!resolved) {
    throw new Error('Aucune version API Salesforce disponible.');
  }
  return resolved;
}

export async function authenticateSalesforce(
  config: SalesforceConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<SalesforceSession> {
  const exp = Math.floor(Date.now() / 1000) + 180;
  const assertion = signJwt(
    {
      iss: config.clientId,
      sub: config.username,
      aud: config.loginUrl,
      exp,
    },
    config.privateKey,
  );

  const body = new URLSearchParams({
    grant_type: JWT_BEARER_GRANT,
    assertion,
  });

  const res = await fetchImpl(`${config.loginUrl}/services/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const json = (await res.json()) as TokenResponse;
  if (!res.ok || !json.access_token || !json.instance_url) {
    const detail = json.error_description ?? json.error ?? res.statusText;
    throw new Error(`Authentification Salesforce échouée : ${detail}`);
  }

  const instanceUrl = json.instance_url.replace(/\/$/, '');
  const apiVersion = await resolveApiVersion(
    instanceUrl,
    json.access_token,
    config.apiVersion,
    fetchImpl,
  );

  return {
    accessToken: json.access_token,
    instanceUrl,
    apiVersion,
  };
}

/** Échappe une valeur littérale SOQL (apostrophes). */
export function escapeSoqlLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Conditions User pour un email métier : sandbox PreprodCP utilise souvent
 * Username `email.preprodcp` et Email `email.invalid`.
 */
export function buildSalesforceUserIdByEmailSoql(email: string): string {
  const e = escapeSoqlLiteral(email.trim());
  return (
    'SELECT Id FROM User WHERE IsActive = true AND (' +
    `Email = '${e}' OR Email = '${e}.invalid' OR ` +
    `Username = '${e}' OR Username = '${e}.preprodcp'` +
    ') LIMIT 1'
  );
}

export async function querySalesforceUserIdByEmail(
  session: SalesforceSession,
  email: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const normalized = email.trim();
  if (!normalized) {
    return null;
  }
  const soql = buildSalesforceUserIdByEmailSoql(normalized);
  const url = `${session.instanceUrl}/services/data/${session.apiVersion}/query?q=${encodeURIComponent(soql)}`;
  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  if (!res.ok) {
    return null;
  }
  const json = (await res.json()) as {
    records?: Array<{ Id?: string }>;
  };
  const id = json.records?.[0]?.Id?.trim();
  return id || null;
}
