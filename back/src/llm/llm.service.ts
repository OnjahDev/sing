import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppSettingService } from '../app-settings/app-setting.service';
import { MistralAgentProvisioner } from '../mistral/mistral-agent.provisioner';
import { MistralConversationsClient } from '../mistral/mistral-conversations.client';
import { LlmCallQueue } from '../mistral/llm-call-queue.service';
import { MistralClient } from '../mistral/mistral.client';
import { MistralConfigService } from '../mistral/mistral.config';
import { modelForTier } from '../mistral/mistral-model.util';
import type { LlmModelTier } from '../app-settings/app-setting.service';
import type { WebSearchReference } from '../mistral/mistral-web-references.util';

export type GenerateParams<T> = {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  /** URLs signées de pièces jointes à attacher (`document_url`) à l'appel. */
  attachments?: string[];
  /** Active la recherche web via l'API Conversations (défaut : config `MISTRAL_WEB_SEARCH_ENABLED`). */
  webSearch?: boolean;
  /**
   * Palier de modèle pour CET appel uniquement (override). Si absent, le palier
   * global (`app-settings`) s'applique. Permet à un workflow (ex. Brief 2) d'utiliser
   * un modèle plus capable sans changer le palier des autres appels.
   */
  modelTier?: LlmModelTier;
};

export type GenerateWithReferencesResult<T> = {
  /** Sortie validée par le schéma Zod. */
  data: T;
  /** Références web sourcées par le connecteur de recherche (URLs réelles). */
  references: WebSearchReference[];
};

/**
 * Service LLM générique : orchestre l'appel du provider courant (Mistral pour V1)
 *   acquire queue slot → call provider (JSON mode) → Zod validation → release.
 *
 * Laisse remonter les exceptions typées (`MistralApiError`, `QueueTimeoutError`,
 * `ZodError`). Le mapping HTTP est fait par `mapLlmErrorToHttp` côté appelant.
 */
@Injectable()
export class LlmService {
  constructor(
    private readonly config: MistralConfigService,
    private readonly queue: LlmCallQueue,
    private readonly chatClient: MistralClient,
    private readonly conversations: MistralConversationsClient,
    private readonly agentProvisioner: MistralAgentProvisioner,
    private readonly settings: AppSettingService,
  ) {}

  /** Vrai si le provider LLM est configuré et prêt à être appelé. */
  isConfigured(): boolean {
    return this.config.hasApiKey();
  }

  async generate<T>(params: GenerateParams<T>): Promise<T> {
    const slot = await this.queue.acquire(this.config.queueTimeoutMs);
    try {
      const wantWebSearch = params.webSearch ?? this.config.webSearchEnabled;
      const raw = wantWebSearch
        ? await this.runWithWebSearch(params)
        : await this.runChatCompletion(params);
      return params.schema.parse(raw);
    } finally {
      slot.release();
    }
  }

  /**
   * Variante recherche web qui retourne, en plus de la sortie validée, les
   * **références** (URLs réellement sourcées). C'est la base de la Phase 1
   * (retrieve) du pipeline Brief 2 : on récupère les URLs candidates pour les
   * vérifier ensuite en code.
   */
  async generateWithReferences<T>(
    params: GenerateParams<T>,
  ): Promise<GenerateWithReferencesResult<T>> {
    const slot = await this.queue.acquire(this.config.queueTimeoutMs);
    try {
      const [tier, searchTemperature] = await Promise.all([
        this.settings.getModelTier(),
        this.settings.getSearchTemperature(),
      ]);
      const agentId = await this.agentProvisioner.getWebSearchAgentId(
        modelForTier(tier),
        searchTemperature,
      );
      const timeoutMs = Math.max(
        this.config.requestTimeoutMs,
        this.config.webSearchRequestTimeoutMs,
      );
      const { data, references } =
        await this.conversations.conversationJsonWithReferences({
          agentId,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          timeoutMs,
          documentUrls: params.attachments,
        });
      return { data: params.schema.parse(data), references };
    } finally {
      slot.release();
    }
  }

  private async runChatCompletion<T>(
    params: GenerateParams<T>,
  ): Promise<unknown> {
    const temperature = await this.settings.getModelTemperature();
    // Override par appel prioritaire sur le palier global.
    const tier = params.modelTier ?? (await this.settings.getModelTier());
    return this.chatClient.chatJson({
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      timeoutMs: this.config.requestTimeoutMs,
      model: modelForTier(tier),
      temperature,
      documentUrls: params.attachments,
    });
  }

  private async runWithWebSearch<T>(
    params: GenerateParams<T>,
  ): Promise<unknown> {
    const [tier, searchTemperature] = await Promise.all([
      this.settings.getModelTier(),
      this.settings.getSearchTemperature(),
    ]);
    const agentId = await this.agentProvisioner.getWebSearchAgentId(
      modelForTier(tier),
      searchTemperature,
    );
    const timeoutMs = Math.max(
      this.config.requestTimeoutMs,
      this.config.webSearchRequestTimeoutMs,
    );
    return this.conversations.conversationJson({
      agentId,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      timeoutMs,
      documentUrls: params.attachments,
    });
  }
}
