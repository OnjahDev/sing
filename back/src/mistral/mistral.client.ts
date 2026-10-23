import { Injectable, Logger } from '@nestjs/common';
import { MistralConfigService } from './mistral.config';
import {
  buildUserContent,
  extractMessageContent,
} from './mistral-content.util';
import {
  describeError,
  isAbortError,
  safeReadText,
  truncate,
} from './mistral-fetch.util';
import { parseLlmJson } from './parse-llm-json.util';

export class MistralApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MistralApiError';
  }
}

export class MistralTimeoutError extends MistralApiError {
  constructor(timeoutMs: number) {
    super(`Timeout de l'appel Mistral (${timeoutMs} ms)`);
    this.name = 'MistralTimeoutError';
  }
}

export class MistralHttpError extends MistralApiError {
  constructor(
    readonly status: number,
    readonly details: string,
  ) {
    super(`HTTP ${status} renvoyé par Mistral : ${details}`);
    this.name = 'MistralHttpError';
  }
}

export class MistralResponseParseError extends MistralApiError {
  constructor(
    message: string,
    readonly rawContent: string | null,
  ) {
    super(message);
    this.name = 'MistralResponseParseError';
  }
}

type MistralChatResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

export type ChatJsonParams = {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  /** Modèle Mistral résolu par l'appelant (palier → modèle) ; défaut : modèle de l'env. */
  model?: string;
  /** Température du modèle ; `null`/absent → aucune température envoyée (défaut API). */
  temperature?: number | null;
  /**
   * URLs signées de pièces jointes (Files API) à attacher à l'appel. Quand non vide,
   * le message user passe en format multimodal (`document_url`) — Mistral OCR-ise les
   * documents et injecte leur texte au modèle.
   */
  documentUrls?: string[];
};

/**
 * Client minimal pour l'API Mistral `POST /chat/completions` en mode JSON
 * (`response_format: { type: 'json_object' }`). Retourne le JSON parsé brut
 * du contenu — la validation Zod est faite par l'appelant.
 *
 * La recherche web (`web_search`) passe par {@link MistralConversationsClient}
 * (voir {@link LlmService}).
 */
@Injectable()
export class MistralClient {
  private readonly logger = new Logger(MistralClient.name);

  constructor(private readonly config: MistralConfigService) {}

  async chatJson(params: ChatJsonParams): Promise<unknown> {
    const attachmentCount = params.documentUrls?.length ?? 0;
    const model = params.model ?? this.config.model;
    const temperature = params.temperature ?? null;
    this.logger.debug(
      `→ Mistral request (model=${model}, temperature=${temperature ?? 'default'}, attachments=${attachmentCount})\n--- system prompt ---\n${params.systemPrompt}\n--- user prompt ---\n${params.userPrompt}`,
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          // Température omise quand non définie : Mistral applique son défaut.
          ...(temperature !== null ? { temperature } : {}),
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: params.systemPrompt },
            {
              role: 'user',
              content: buildUserContent(params.userPrompt, params.documentUrls),
            },
          ],
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw new MistralTimeoutError(params.timeoutMs);
      }
      throw new MistralApiError(
        `Échec réseau lors de l'appel Mistral : ${describeError(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await safeReadText(response);
      throw new MistralHttpError(response.status, truncate(body, 500));
    }

    let payload: MistralChatResponse;
    try {
      payload = (await response.json()) as MistralChatResponse;
    } catch (err) {
      throw new MistralResponseParseError(
        `Réponse Mistral non-JSON : ${describeError(err)}`,
        null,
      );
    }

    const content = extractMessageContent(
      payload.choices?.[0]?.message?.content,
    );
    if (content.length === 0) {
      throw new MistralResponseParseError(
        'Réponse Mistral sans champ choices[0].message.content',
        null,
      );
    }

    this.logger.debug(`← Mistral response (raw content)\n${content}`);

    try {
      return parseLlmJson(content);
    } catch (err) {
      throw new MistralResponseParseError(
        `Contenu Mistral non-JSON : ${describeError(err)}`,
        content,
      );
    }
  }
}
