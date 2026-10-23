import { generateKeyPairSync } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { SalesforceService } from './salesforce.service';

describe('SalesforceService', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const envBackup = { ...process.env };

  beforeEach(() => {
    process.env.SF_LOGIN_URL = 'https://test.salesforce.com';
    process.env.SF_CLIENT_ID = 'consumer-key';
    process.env.SF_USERNAME = 'integration@example.com';
    process.env.SF_PRIVATE_KEY = pem;
    process.env.SF_API_VERSION = 'v62.0';
    process.env.SF_TASK_RECORD_TYPE_ID = '012TESTRECORDTYPE';
    delete process.env.SF_PRIVATE_KEY_PATH;
  });

  afterEach(() => {
    process.env = { ...envBackup };
    jest.restoreAllMocks();
  });

  const originalFetch = global.fetch;

  afterAll(() => {
    global.fetch = originalFetch;
  });

  function mockToken(): {
    ok: boolean;
    status: number;
    text: () => Promise<string>;
  } {
    return {
      ok: true,
      status: 200,
      text: () =>
        Promise.resolve(
          JSON.stringify({
            access_token: 'sf-token',
            instance_url: 'https://example.my.salesforce.com',
          }),
        ),
    };
  }

  it('obtient un token JWT puis crée une tâche', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        text: () =>
          Promise.resolve(
            JSON.stringify({ id: '00T000000000001', success: true }),
          ),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    const result = await service.createTestTask('[VAS] Test unitaire');

    expect(result).toEqual({ id: '00T000000000001', success: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [taskUrl, taskInit] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(taskUrl).toBe(
      'https://example.my.salesforce.com/services/data/v62.0/sobjects/Task/',
    );
    const body = JSON.parse(taskInit.body as string) as {
      Subject: string;
      Status: string;
      RecordTypeId: string;
    };
    expect(body.Subject).toBe('[VAS] Test unitaire');
    expect(body.Status).toBe('Not Started');
    expect(body.RecordTypeId).toBe('012TESTRECORDTYPE');
  });

  it('lit une tâche par id', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              Id: '00T000000000001',
              Subject: 'Ma tâche',
              Status: 'Not Started',
            }),
          ),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    const task = await service.getTask('00T000000000001');

    expect(task.Id).toBe('00T000000000001');
    expect(task.Subject).toBe('Ma tâche');
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(
      'https://example.my.salesforce.com/services/data/v62.0/sobjects/Task/00T000000000001',
    );
    expect(init.method).toBe('GET');
  });

  it('met à jour une tâche via PATCH', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
        text: () => Promise.resolve(''),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    const result = await service.updateTask('00T000000000001', {
      Subject: 'Nouveau sujet',
      Description: 'Contenu',
    });

    expect(result).toEqual({ success: true });
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({
      Subject: 'Nouveau sujet',
      Description: 'Contenu',
    });
  });

  it('refuse une mise à jour sans champs', async () => {
    const service = new SalesforceService();
    await expect(
      service.updateTask('00T000000000001', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('supprime une tâche via DELETE', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
        text: () => Promise.resolve(''),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    const result = await service.deleteTask('00T000000000001');

    expect(result).toEqual({ success: true });
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toContain('/sobjects/Task/00T000000000001');
    expect(init.method).toBe('DELETE');
  });

  it('réutilise le token en cache sur un second appel', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValue({
        ok: true,
        status: 201,
        text: () =>
          Promise.resolve(
            JSON.stringify({ id: '00T000000000002', success: true }),
          ),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    await service.createTask({ Subject: 'Tâche 1' });
    await service.createTask({ Subject: 'Tâche 2' });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('réattribue des tâches en n’envoyant que OwnerId (composite, allOrNone=false)', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(mockToken())
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: () =>
          Promise.resolve(
            JSON.stringify([{ id: '00T000000000001AAA', success: true }]),
          ),
      });
    global.fetch = fetchMock as typeof fetch;

    const service = new SalesforceService();
    const result = await service.updateTaskOwners([
      { id: '00T000000000001AAA', ownerId: '005000000000001AAA' },
    ]);

    expect(result).toEqual([{ id: '00T000000000001AAA', success: true }]);
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(
      'https://example.my.salesforce.com/services/data/v62.0/composite/sobjects',
    );
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({
      allOrNone: false,
      records: [
        {
          attributes: { type: 'Task' },
          id: '00T000000000001AAA',
          OwnerId: '005000000000001AAA',
        },
      ],
    });
  });

  it('refuse un identifiant mal formé avant tout appel Salesforce', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    const service = new SalesforceService();

    await expect(
      service.updateTaskOwners([
        { id: "00T') OR Id != ('", ownerId: '005000000000001AAA' },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.getTaskOwnersByIds(["00T' OR Name != '"]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuse la réattribution en environnement dry-run', async () => {
    process.env.SF_TASK_SYNC_DRY_RUN = 'true';
    const fetchMock = jest.fn();
    global.fetch = fetchMock as typeof fetch;
    const service = new SalesforceService();

    await expect(
      service.updateTaskOwners([
        { id: '00T000000000001AAA', ownerId: '005000000000001AAA' },
      ]),
    ).rejects.toThrow(/dry-run/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
