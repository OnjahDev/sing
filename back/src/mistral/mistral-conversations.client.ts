import { Injectable, Logger } from '@nestjs/common';
import {
  MistralApiError,
  MistralHttpError,
  MistralResponseParseError,
  MistralTimeoutError,
} from './mistral.client';
import { MistralConfigService } from './mistral.config';
import {
  buildUserContent,
  extractMessageContent,
} from './mistral-content.util';
import {
  extractToolReferences,
  type WebSearchReference,
} from './mistral-web-references.util';
import { parseLlmJson } from './parse-llm-json.util';
import {
  describeError,
  isAbortError,
  safeReadText,
  truncate,
} from './mistral-fetch.util';

export type ConversationJsonParams = {
  agentId: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  documentUrls?: string[];
};

type ConversationOutputEntry = {
  type?: string;
  name?: string;
  arguments?: string;
  content?: unknown;
};

type ConversationResponse = {
  outputs?: ConversationOutputEntry[];
};

export type ConversationJsonResult = {
  /** JSON validé renvoyé par l'agent (réponse rédigée). */
  data: unknown;
  /** Références web sourcées par le connecteur de recherche (URLs réelles). */
  references: WebSearchReference[];
};

/**
 * Client pour `POST /v1/conversations` — seul endpoint supportant le connecteur
 * `web_search` (non disponible sur `chat/completions`).
 */
@Injectable()
export class MistralConversationsClient {
  private readonly logger = new Logger(MistralConversationsClient.name);

  constructor(private readonly config: MistralConfigService) {}

  async conversationJson(params: ConversationJsonParams): Promise<unknown> {
    const { content } = await this.runConversation(params);
    return this.parseJsonContent(content);
  }

  /**
   * Variante qui retourne, en plus du JSON rédigé, les **références web** citées par
   * le connecteur de recherche (chunks `tool_reference` du `message.output`). Ce sont
   * les vraies URLs sourcées — jusqu'ici ignorées — qui alimentent la couche de
   * vérification du Brief 2 (date réelle + fraîcheur).
   */
  async conversationJsonWithReferences(
    params: ConversationJsonParams,
  ): Promise<ConversationJsonResult> {
    const { content, outputs } = await this.runConversation(params);
    const references = extractToolReferences(outputs);
    this.logger.debug(
      `← Mistral conversation : ${references.length} référence(s) web capturée(s)`,
    );
    return { data: this.parseJsonContent(content), references };
  }

  private async runConversation(
    params: ConversationJsonParams,
  ): Promise<{ content: string; outputs: ConversationOutputEntry[] }> {
    const attachmentCount = params.documentUrls?.length ?? 0;
    this.logger.debug(
      `→ Mistral conversation (agent=${params.agentId}, attachments=${attachmentCount})\n--- system prompt ---\n${params.systemPrompt}\n--- user prompt ---\n${params.userPrompt}`,
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}/conversations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          agent_id: params.agentId,
          stream: false,
          inputs: [
            {
              role: 'user',
              content: buildUserContent(
                mergeSystemAndUserPrompt(
                  params.systemPrompt,
                  params.userPrompt,
                ),
                params.documentUrls,
              ),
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
        `Échec réseau lors de l'appel Mistral Conversations : ${describeError(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await safeReadText(response);
      throw new MistralHttpError(response.status, truncate(body, 500));
    }

    let payload: ConversationResponse;
    try {
      payload = (await response.json()) as ConversationResponse;
    } catch (err) {
      throw new MistralResponseParseError(
        `Réponse Mistral Conversations non-JSON : ${describeError(err)}`,
        null,
      );
    }

    const outputs = payload.outputs ?? [];
    this.logToolExecutions(outputs);

    const content = extractLastMessageOutput(outputs);
    if (content.length === 0) {
      throw new MistralResponseParseError(
        'Réponse Mistral Conversations sans message.output textuel',
        null,
      );
    }

    this.logger.debug(`← Mistral conversation (raw content)\n${content}`);

    return { content, outputs };
  }

  private parseJsonContent(content: string): unknown {
    try {
      return parseLlmJson(content);
    } catch (err) {
      throw new MistralResponseParseError(
        `Contenu Mistral Conversations non-JSON : ${describeError(err)}`,
        content,
      );
    }
  }

  private logToolExecutions(outputs: ConversationOutputEntry[]): void {
    for (const entry of outputs) {
      if (entry.type !== 'tool.execution') continue;
      this.logger.debug(
        `← Mistral tool.execution name=${entry.name ?? 'unknown'} arguments=${entry.arguments ?? '{}'}`,
      );
    }
  }
}

/**
 * L'API Conversations n'accepte que `user`/`assistant` dans `inputs`. On fusionne
 * donc le system prompt dans le user prompt en gardant une séparation explicite
 * pour préserver la lisibilité côté modèle.
 */
function mergeSystemAndUserPrompt(
  systemPrompt: string,
  userPrompt: string,
): string {
  const trimmedSystem = systemPrompt.trim();
  if (trimmedSystem.length === 0) {
    return userPrompt;
  }
  return `${trimmedSystem}\n\n---\n\n${userPrompt}`;
}

/** Dernier `message.output` de la conversation (réponse assistant finale). */
export function extractLastMessageOutput(
  outputs: ConversationOutputEntry[],
): string {
  let last = '';
  for (const entry of outputs) {
    if (entry.type === 'message.output') {
      const text = extractMessageContent(entry.content);
      if (text.length > 0) {
        last = text;
      }
    }
  }
  return last;
}
