import { z, ZodError } from 'zod';
import { LlmService } from './llm.service';
import type { MistralAgentProvisioner } from '../mistral/mistral-agent.provisioner';
import type { MistralConversationsClient } from '../mistral/mistral-conversations.client';
import type { MistralConfigService } from '../mistral/mistral.config';
import type { LlmCallQueue } from '../mistral/llm-call-queue.service';
import { MistralClient, MistralHttpError } from '../mistral/mistral.client';
import type {
  AppSettingService,
  LlmModelTier,
} from '../app-settings/app-setting.service';

const fooBarSchema = z.object({
  foo: z.string(),
  bar: z.number(),
});

function makeSettings(overrides?: {
  modelTier?: LlmModelTier;
  modelTemperature?: number | null;
  searchTemperature?: number;
}): AppSettingService {
  return {
    getModelTier: jest.fn(() =>
      Promise.resolve(overrides?.modelTier ?? 'SMALL'),
    ),
    getModelTemperature: jest.fn(() =>
      Promise.resolve(overrides?.modelTemperature ?? null),
    ),
    getSearchTemperature: jest.fn(() =>
      Promise.resolve(overrides?.searchTemperature ?? 0.2),
    ),
  } as unknown as AppSettingService;
}

function makeConfig(
  overrides: Partial<MistralConfigService> = {},
): MistralConfigService {
  return {
    requestTimeoutMs: 1000,
    queueTimeoutMs: 1000,
    webSearchEnabled: true,
    webSearchRequestTimeoutMs: 120_000,
    ...overrides,
  } as unknown as MistralConfigService;
}

function makeQueue(release: jest.Mock): {
  queue: LlmCallQueue;
  acquire: jest.Mock;
} {
  const acquire = jest.fn(() => Promise.resolve({ release }));
  return {
    queue: { acquire } as unknown as LlmCallQueue,
    acquire,
  };
}

describe('LlmService.generate', () => {
  it('appelle chatJson sans web search par défaut si webSearch=false', async () => {
    const release = jest.fn();
    const { queue, acquire } = makeQueue(release);
    const chatJson = jest.fn(() => Promise.resolve({ foo: 'hello', bar: 42 }));
    const conversationJson = jest.fn();
    const getWebSearchAgentId = jest.fn();
    const service = new LlmService(
      makeConfig({ webSearchEnabled: true }),
      queue,
      { chatJson } as unknown as MistralClient,
      { conversationJson } as unknown as MistralConversationsClient,
      { getWebSearchAgentId } as unknown as MistralAgentProvisioner,
      makeSettings(),
    );

    const result = await service.generate({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      schema: fooBarSchema,
      webSearch: false,
    });

    expect(acquire).toHaveBeenCalledTimes(1);
    expect(chatJson).toHaveBeenCalledWith({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 1000,
      model: 'mistral-small-latest',
      temperature: null,
      documentUrls: undefined,
    });
    expect(conversationJson).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ foo: 'hello', bar: 42 });
  });

  it('utilise le palier override (modelTier) sans lire le palier global', async () => {
    const release = jest.fn();
    const { queue } = makeQueue(release);
    const chatJson = jest.fn(() => Promise.resolve({ foo: 'x', bar: 1 }));
    const settings = makeSettings({ modelTier: 'SMALL' });
    const service = new LlmService(
      makeConfig({ webSearchEnabled: false }),
      queue,
      { chatJson } as unknown as MistralClient,
      { conversationJson: jest.fn() } as unknown as MistralConversationsClient,
      { getWebSearchAgentId: jest.fn() } as unknown as MistralAgentProvisioner,
      settings,
    );

    await service.generate({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      schema: fooBarSchema,
      webSearch: false,
      modelTier: 'MEDIUM',
    });

    expect(chatJson).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'mistral-medium-latest' }),
    );
    // L'override court-circuite la lecture du palier global.
    // settings.getModelTier is a jest mock; referencing it for the assertion is
    // safe (no real `this` binding involved).
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(settings.getModelTier).not.toHaveBeenCalled();
  });

  it('route vers conversations quand webSearch=true', async () => {
    const release = jest.fn();
    const { queue } = makeQueue(release);
    const chatJson = jest.fn();
    const conversationJson = jest.fn(() =>
      Promise.resolve({ foo: 'from-web', bar: 7 }),
    );
    const getWebSearchAgentId = jest.fn(() => Promise.resolve('ag_test'));
    const service = new LlmService(
      makeConfig(),
      queue,
      { chatJson } as unknown as MistralClient,
      { conversationJson } as unknown as MistralConversationsClient,
      { getWebSearchAgentId } as unknown as MistralAgentProvisioner,
      makeSettings(),
    );

    const result = await service.generate({
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      schema: fooBarSchema,
      webSearch: true,
      attachments: ['https://files.example/a'],
    });

    expect(getWebSearchAgentId).toHaveBeenCalledWith(
      'mistral-small-latest',
      0.2,
    );
    expect(chatJson).not.toHaveBeenCalled();
    expect(conversationJson).toHaveBeenCalledWith({
      agentId: 'ag_test',
      systemPrompt: 'SYS',
      userPrompt: 'USR',
      timeoutMs: 120_000,
      documentUrls: ['https://files.example/a'],
    });
    expect(result).toEqual({ foo: 'from-web', bar: 7 });
  });

  it('release le slot même si l’appel provider échoue', async () => {
    const release = jest.fn();
    const { queue } = makeQueue(release);
    const chatJson = jest.fn(() =>
      Promise.reject(new MistralHttpError(503, 'down')),
    );
    const service = new LlmService(
      makeConfig({ webSearchEnabled: false }),
      queue,
      { chatJson } as unknown as MistralClient,
      { conversationJson: jest.fn() } as unknown as MistralConversationsClient,
      {
        getWebSearchAgentId: jest.fn(),
      } as unknown as MistralAgentProvisioner,
      makeSettings(),
    );

    await expect(
      service.generate({
        systemPrompt: 's',
        userPrompt: 'u',
        schema: fooBarSchema,
        webSearch: false,
      }),
    ).rejects.toBeInstanceOf(MistralHttpError);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('release le slot et propage ZodError si la réponse ne respecte pas le schéma', async () => {
    const release = jest.fn();
    const { queue } = makeQueue(release);
    const chatJson = jest.fn(() => Promise.resolve({ invalide: true }));
    const service = new LlmService(
      makeConfig({ webSearchEnabled: false }),
      queue,
      { chatJson } as unknown as MistralClient,
      { conversationJson: jest.fn() } as unknown as MistralConversationsClient,
      {
        getWebSearchAgentId: jest.fn(),
      } as unknown as MistralAgentProvisioner,
      makeSettings(),
    );

    await expect(
      service.generate({
        systemPrompt: 's',
        userPrompt: 'u',
        schema: fooBarSchema,
        webSearch: false,
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(release).toHaveBeenCalledTimes(1);
  });
});
