import { Injectable, Logger } from '@nestjs/common';
import { MistralApiError, MistralHttpError } from './mistral.client';
import { MistralConfigService } from './mistral.config';
import {
  describeError,
  isAbortError,
  safeReadText,
  truncate,
} from './mistral-fetch.util';

const WEB_SEARCH_AGENT_NAME = 'vas-websearch';
/** Température historique de l'agent web_search, fallback si l'appelant n'en passe pas. */
const FALLBACK_SEARCH_TEMPERATURE = 0.2;
const WEB_SEARCH_AGENT_INSTRUCTIONS =
  'Tu peux utiliser web_search pour récupérer des informations à jour sur le web. Réponds uniquement en JSON valide selon la consigne du message système.';

type CreateAgentResponse = {
  id?: string;
};

/**
 * Provisionne paresseusement un agent Mistral avec le connecteur `web_search`.
 * L'ID est mis en cache en mémoire pour la durée du processus.
 */
@Injectable()
export class MistralAgentProvisioner {
  private readonly logger = new Logger(MistralAgentProvisioner.name);
  private cached: { signature: string; idPromise: Promise<string> } | null =
    null;

  constructor(private readonly config: MistralConfigService) {}

  /**
   * Modèle et température sont figés à la création de l'agent Mistral : si l'admin
   * les change, la signature diffère et on re-provisionne un nouvel agent.
   */
  async getWebSearchAgentId(
    model?: string,
    searchTemperature?: number,
  ): Promise<string> {
    const resolvedModel = model ?? this.config.model;
    const resolvedTemperature =
      searchTemperature ?? FALLBACK_SEARCH_TEMPERATURE;
    const signature = `${resolvedModel}|${resolvedTemperature}`;

    if (!this.cached || this.cached.signature !== signature) {
      const idPromise = this.createWebSearchAgent(
        resolvedModel,
        resolvedTemperature,
      ).catch((err) => {
        if (this.cached?.signature === signature) this.cached = null;
        throw err;
      });
      this.cached = { signature, idPromise };
    }
    return this.cached.idPromise;
  }

  /** Réinitialise le cache (tests ou retry après échec manuel). */
  invalidate(): void {
    this.cached = null;
  }

  private async createWebSearchAgent(
    model: string,
    temperature: number,
  ): Promise<string> {
    this.logger.log(
      `Création de l'agent Mistral « ${WEB_SEARCH_AGENT_NAME} » (model=${model}, temperature=${temperature}, tools=${this.config.webSearchType})…`,
    );

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}/agents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          name: WEB_SEARCH_AGENT_NAME,
          instructions: WEB_SEARCH_AGENT_INSTRUCTIONS,
          tools: [{ type: this.config.webSearchType }],
          completion_args: {
            temperature,
            response_format: { type: 'json_object' },
          },
        }),
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw new MistralApiError(
          "Timeout lors de la création de l'agent Mistral web_search",
        );
      }
      throw new MistralApiError(
        `Échec réseau lors de la création de l'agent Mistral : ${describeError(err)}`,
      );
    }

    if (!response.ok) {
      const body = await safeReadText(response);
      throw new MistralHttpError(response.status, truncate(body, 500));
    }

    let payload: CreateAgentResponse;
    try {
      payload = (await response.json()) as CreateAgentResponse;
    } catch (err) {
      throw new MistralApiError(
        `Réponse création agent Mistral non-JSON : ${describeError(err)}`,
      );
    }

    const id = payload.id?.trim();
    if (!id) {
      throw new MistralApiError(
        'Réponse création agent Mistral sans champ « id »',
      );
    }

    this.logger.log(`Agent Mistral web_search provisionné : ${id}`);
    return id;
  }
}
