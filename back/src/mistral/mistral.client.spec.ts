import {
  MistralClient,
  MistralHttpError,
  MistralResponseParseError,
  MistralTimeoutError,
} from './mistral.client';
import type { MistralConfigService } from './mistral.config';

function makeConfig(
  overrides: Partial<MistralConfigService> = {},
): MistralConfigService {
  return {
    apiKey: 'test-key',
    model: 'mistral-small-latest',
    baseUrl: 'https://api.example.com/v1',
    webSearchEnabled: false,
    webSearchType: 'web_search',
    webSearchRequestTimeoutMs: 120_000,
    ...overrides,
  } as unknown as MistralConfigService;
}

function makeFetchOk(content: string): jest.Mock {
  return jest.fn(() =>
    Promise.resolve(
      new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
}

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('MistralClient.chatJson', () => {
  it('retourne le contenu JSON parsé en cas de succès', async () => {
    global.fetch = makeFetchOk(
      JSON.stringify({ schemaVersion: 1, brief1: 'ok' }),
    );
    const client = new MistralClient(makeConfig());
    const result = await client.chatJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 1000,
    });
    expect(result).toEqual({ schemaVersion: 1, brief1: 'ok' });
  });

  it('envoie le bon body (model, response_format, messages)', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      model: string;
      response_format: { type: string };
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe('mistral-small-latest');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages).toEqual([
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'USR' },
    ]);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer test-key',
    );
  });

  it('utilise le modèle fourni et inclut temperature quand définie', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
      model: 'mistral-large-latest',
      temperature: 0.7,
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      model: string;
      temperature?: number;
    };
    expect(body.model).toBe('mistral-large-latest');
    expect(body.temperature).toBe(0.7);
  });

  it('omet temperature du body quand null', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
      model: 'mistral-small-latest',
      temperature: null,
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { temperature?: number };
    expect(body.temperature).toBeUndefined();
  });

  it('passe en content multimodal quand documentUrls est fourni', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
      documentUrls: ['https://files.example/a', 'https://files.example/b'],
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      messages: Array<{ role: string; content: unknown }>;
    };
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.messages[1]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'USR' },
        { type: 'document_url', document_url: 'https://files.example/a' },
        { type: 'document_url', document_url: 'https://files.example/b' },
      ],
    });
  });

  it('n’envoie pas de tools sur chat/completions', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { tools?: unknown };
    expect(body.tools).toBeUndefined();
  });

  it('concatène les chunks text quand content est un tableau', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: [
                    { type: 'text', text: '{"schemaVersion":' },
                    { type: 'text', text: '1,"ok":true}' },
                  ],
                },
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );
    const client = new MistralClient(makeConfig());
    const result = await client.chatJson({
      systemPrompt: 's',
      userPrompt: 'u',
      timeoutMs: 1000,
    });
    expect(result).toEqual({ schemaVersion: 1, ok: true });
  });

  it('garde un content string quand documentUrls est vide', async () => {
    const mock = makeFetchOk(JSON.stringify({ ok: true }));
    global.fetch = mock;
    const client = new MistralClient(makeConfig());
    await client.chatJson({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
      documentUrls: [],
    });
    const [, init] = mock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      messages: Array<{ role: string; content: unknown }>;
    };
    expect(body.messages[1]).toEqual({ role: 'user', content: 'USR' });
  });

  it('mappe AbortError → MistralTimeoutError', async () => {
    global.fetch = jest.fn(() => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    });
    const client = new MistralClient(makeConfig());
    await expect(
      client.chatJson({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 100 }),
    ).rejects.toBeInstanceOf(MistralTimeoutError);
  });

  it('lève MistralHttpError sur HTTP 4xx avec status + body tronqué', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(new Response('Unauthorized', { status: 401 })),
    );
    const client = new MistralClient(makeConfig());
    try {
      await client.chatJson({
        systemPrompt: 's',
        userPrompt: 'u',
        timeoutMs: 100,
      });
      fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(MistralHttpError);
      expect((err as MistralHttpError).status).toBe(401);
      expect((err as MistralHttpError).details).toContain('Unauthorized');
    }
  });

  it('lève MistralHttpError sur HTTP 5xx', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(new Response('Server error', { status: 503 })),
    );
    const client = new MistralClient(makeConfig());
    try {
      await client.chatJson({
        systemPrompt: 's',
        userPrompt: 'u',
        timeoutMs: 100,
      });
      fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(MistralHttpError);
      expect((err as MistralHttpError).status).toBe(503);
    }
  });

  it('lève MistralResponseParseError si choices[0].message.content manque', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ choices: [{}] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    const client = new MistralClient(makeConfig());
    await expect(
      client.chatJson({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 100 }),
    ).rejects.toBeInstanceOf(MistralResponseParseError);
  });

  it('lève MistralResponseParseError si le content est du non-JSON', async () => {
    global.fetch = makeFetchOk('not a json');
    const client = new MistralClient(makeConfig());
    await expect(
      client.chatJson({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 100 }),
    ).rejects.toBeInstanceOf(MistralResponseParseError);
  });
});
