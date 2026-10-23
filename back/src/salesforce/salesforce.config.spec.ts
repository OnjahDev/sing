import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { parseSalesforceConfig } from './salesforce.config';

describe('parseSalesforceConfig', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

  const baseEnv: NodeJS.ProcessEnv = {
    SF_LOGIN_URL: 'https://test.salesforce.com',
    SF_CLIENT_ID: 'consumer-key',
    SF_USERNAME: 'integration@example.com',
    SF_PRIVATE_KEY: privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString(),
  };

  it('parse une config complète avec clé inline', () => {
    const config = parseSalesforceConfig(baseEnv, '/tmp');
    expect(config.loginUrl).toBe('https://test.salesforce.com');
    expect(config.clientId).toBe('consumer-key');
    expect(config.username).toBe('integration@example.com');
    expect(config.apiVersion).toBeNull();
    expect(config.privateKey).toContain('BEGIN PRIVATE KEY');
  });

  it('lit SF_PRIVATE_KEY_PATH en priorité', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'sf-config-'));
    const pemPath = path.join(dir, 'sf.pem');
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    writeFileSync(pemPath, pem, 'utf8');

    const config = parseSalesforceConfig(
      {
        ...baseEnv,
        SF_PRIVATE_KEY: 'ignored',
        SF_PRIVATE_KEY_PATH: pemPath,
      },
      dir,
    );

    expect(config.privateKey).toBe(pem.trim());
  });

  it('résout un chemin relatif depuis baseDir', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'sf-config-'));
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    writeFileSync(path.join(dir, 'relative.pem'), pem, 'utf8');

    const config = parseSalesforceConfig(
      {
        SF_LOGIN_URL: baseEnv.SF_LOGIN_URL,
        SF_CLIENT_ID: baseEnv.SF_CLIENT_ID,
        SF_USERNAME: baseEnv.SF_USERNAME,
        SF_PRIVATE_KEY_PATH: 'relative.pem',
        SF_API_VERSION: 'v59.0',
      },
      dir,
    );

    expect(config.apiVersion).toBe('v59.0');
    expect(config.privateKey).toBe(pem.trim());
  });

  it('lève si variables obligatoires manquantes', () => {
    expect(() => parseSalesforceConfig({}, '/tmp')).toThrow(
      'SF_LOGIN_URL, SF_CLIENT_ID, SF_USERNAME',
    );
  });

  it('rejette un certificat public à la place d’une clé privée', () => {
    expect(() =>
      parseSalesforceConfig(
        {
          ...baseEnv,
          SF_PRIVATE_KEY:
            '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----',
        },
        '/tmp',
      ),
    ).toThrow('certificat public');
  });

  it('lève si aucune clé privée', () => {
    expect(() =>
      parseSalesforceConfig(
        {
          SF_LOGIN_URL: 'https://test.salesforce.com',
          SF_CLIENT_ID: 'id',
          SF_USERNAME: 'user',
        },
        '/tmp',
      ),
    ).toThrow('SF_PRIVATE_KEY_PATH');
  });
});
