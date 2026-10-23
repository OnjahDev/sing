import { MistralAgentProvisioner } from './mistral-agent.provisioner';
import { MistralHttpError } from './mistral.client';
import type { MistralConfigService } from './mistral.config';

function makeConfig(): MistralConfigService {
  return {
    apiKey: 'test-key',
    model: 'mistral-medium-latest',
    baseUrl: 'https://api.example.com/v1',
    webSearchType: 'web_search',
  } as unknown as MistralConfigService;
}

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

describe('MistralAgentProvisioner', () => {
  it('crée un agent et met en cache l’ID', async () => {
    const mock = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ id: 'ag_cached' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    global.fetch = mock;
    const provisioner = new MistralAgentProvisioner(makeConfig());

    const id1 = await provisioner.getWebSearchAgentId();
    const id2 = await provisioner.getWebSearchAgentId();

    expect(id1).toBe('ag_cached');
    expect(id2).toBe('ag_cached');
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('déduplique les créations concurrentes', async () => {
    let resolveFetch!: () => void;
    const fetchGate = new Promise<void>((r) => {
      resolveFetch = r;
    });
    const mock = jest.fn(() =>
      fetchGate.then(() =>
        Promise.resolve(
          new Response(JSON.stringify({ id: 'ag_concurrent' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        ),
      ),
    );
    global.fetch = mock;
    const provisioner = new MistralAgentProvisioner(makeConfig());

    const p1 = provisioner.getWebSearchAgentId();
    const p2 = provisioner.getWebSearchAgentId();
    resolveFetch();
    const [id1, id2] = await Promise.all([p1, p2]);

    expect(id1).toBe('ag_concurrent');
    expect(id2).toBe('ag_concurrent');
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('invalide le cache après échec HTTP pour permettre un retry', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(new Response('fail', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ag_retry' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    const provisioner = new MistralAgentProvisioner(makeConfig());

    await expect(provisioner.getWebSearchAgentId()).rejects.toBeInstanceOf(
      MistralHttpError,
    );
    const id = await provisioner.getWebSearchAgentId();
    expect(id).toBe('ag_retry');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('utilise le modèle et la température passés par l’appelant', async () => {
    const mock = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ id: 'ag_args' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    global.fetch = mock;
    const provisioner = new MistralAgentProvisioner(makeConfig());
    await provisioner.getWebSearchAgentId('mistral-large-latest', 0.9);

    const [, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      model: string;
      completion_args: { temperature: number };
    };
    expect(body.model).toBe('mistral-large-latest');
    expect(body.completion_args.temperature).toBe(0.9);
  });

  it('re-provisionne un agent quand le modèle ou la température changent', async () => {
    const mock = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ag_a' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'ag_b' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    global.fetch = mock;
    const provisioner = new MistralAgentProvisioner(makeConfig());

    const id1 = await provisioner.getWebSearchAgentId(
      'mistral-small-latest',
      0.2,
    );
    const id2 = await provisioner.getWebSearchAgentId(
      'mistral-medium-latest',
      0.2,
    );
    // même signature que id2 → pas de nouvel appel
    const id3 = await provisioner.getWebSearchAgentId(
      'mistral-medium-latest',
      0.2,
    );

    expect(id1).toBe('ag_a');
    expect(id2).toBe('ag_b');
    expect(id3).toBe('ag_b');
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('envoie tools web_search à la création', async () => {
    const mock = jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ id: 'ag_x' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    global.fetch = mock;
    const provisioner = new MistralAgentProvisioner(makeConfig());
    await provisioner.getWebSearchAgentId();

    const [, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      model: string;
      name: string;
      tools: Array<{ type: string }>;
      completion_args: {
        temperature: number;
        response_format: { type: string };
      };
    };
    expect(body.model).toBe('mistral-medium-latest');
    expect(body.name).toBe('vas-websearch');
    expect(body.tools).toEqual([{ type: 'web_search' }]);
    expect(body.completion_args).toEqual({
      temperature: 0.2,
      response_format: { type: 'json_object' },
    });
  });
});
