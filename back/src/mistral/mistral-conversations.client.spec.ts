import {
  MistralConversationsClient,
  extractLastMessageOutput,
} from './mistral-conversations.client';
import {
  MistralHttpError,
  MistralResponseParseError,
  MistralTimeoutError,
} from './mistral.client';
import type { MistralConfigService } from './mistral.config';

function makeConfig(): MistralConfigService {
  return {
    apiKey: 'test-key',
    baseUrl: 'https://api.example.com/v1',
  } as unknown as MistralConfigService;
}

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('extractLastMessageOutput', () => {
  it('retourne le dernier message.output textuel', () => {
    const text = extractLastMessageOutput([
      { type: 'tool.execution', name: 'web_search' },
      {
        type: 'message.output',
        content: [{ type: 'text', text: '{"first":1}' }],
      },
      {
        type: 'message.output',
        content: [{ type: 'text', text: '{"final":true}' }],
      },
    ]);
    expect(text).toBe('{"final":true}');
  });
});

describe('MistralConversationsClient.conversationJson', () => {
  it('retourne le JSON parsé du dernier message.output', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            outputs: [
              { type: 'tool.execution', name: 'web_search', arguments: '{}' },
              {
                type: 'message.output',
                content: [{ type: 'text', text: '{"ok":true}' }],
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    const client = new MistralConversationsClient(makeConfig());
    const result = await client.conversationJson({
      agentId: 'ag_test',
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 5000,
    });
    expect(result).toEqual({ ok: true });
  });

  it('fusionne system+user dans un unique input role=user (system role interdit)', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            outputs: [
              {
                type: 'message.output',
                content: '{"x":1}',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    const client = new MistralConversationsClient(makeConfig());
    await client.conversationJson({
      agentId: 'ag_123',
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 5000,
      documentUrls: ['https://files.example/doc'],
    });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe('https://api.example.com/v1/conversations');
    const body = JSON.parse(init.body as string) as {
      agent_id: string;
      stream: boolean;
      inputs: Array<{ role: string; content: unknown }>;
      completion_args?: unknown;
    };
    expect(body.agent_id).toBe('ag_123');
    expect(body.stream).toBe(false);
    expect(body.completion_args).toBeUndefined();
    expect(body.inputs).toHaveLength(1);
    expect(body.inputs[0]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'SYS\n\n---\n\nUSR' },
        { type: 'document_url', document_url: 'https://files.example/doc' },
      ],
    });
  });

  it('fusionne system+user en string simple sans document_url', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            outputs: [
              {
                type: 'message.output',
                content: '{"ok":true}',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );
    const client = new MistralConversationsClient(makeConfig());
    await client.conversationJson({
      agentId: 'ag_42',
      systemPrompt: 'Consignes',
      userPrompt: 'Question',
      timeoutMs: 5000,
    });
    const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [
      string,
      RequestInit,
    ];
    const body = JSON.parse(init.body as string) as {
      inputs: Array<{ role: string; content: unknown }>;
    };
    expect(body.inputs).toHaveLength(1);
    expect(body.inputs[0]).toEqual({
      role: 'user',
      content: 'Consignes\n\n---\n\nQuestion',
    });
  });

  it('mappe AbortError → MistralTimeoutError', async () => {
    global.fetch = jest.fn(() => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    });
    const client = new MistralConversationsClient(makeConfig());
    await expect(
      client.conversationJson({
        agentId: 'ag_test',
        systemPrompt: 's',
        userPrompt: 'u',
        timeoutMs: 100,
      }),
    ).rejects.toBeInstanceOf(MistralTimeoutError);
  });

  it('lève MistralHttpError sur HTTP 4xx', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(new Response('Bad', { status: 400 })),
    );
    const client = new MistralConversationsClient(makeConfig());
    await expect(
      client.conversationJson({
        agentId: 'ag_test',
        systemPrompt: 's',
        userPrompt: 'u',
        timeoutMs: 100,
      }),
    ).rejects.toBeInstanceOf(MistralHttpError);
  });

  it('lève MistralResponseParseError sans message.output', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ outputs: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    const client = new MistralConversationsClient(makeConfig());
    await expect(
      client.conversationJson({
        agentId: 'ag_test',
        systemPrompt: 's',
        userPrompt: 'u',
        timeoutMs: 100,
      }),
    ).rejects.toBeInstanceOf(MistralResponseParseError);
  });
});
