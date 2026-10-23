import {
  HttpException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ZodError } from 'zod';
import {
  MistralHttpError,
  MistralResponseParseError,
  MistralTimeoutError,
} from '../mistral/mistral.client';
import { QueueTimeoutError } from '../mistral/llm-call-queue.service';

const logger = new Logger('LlmErrorMapper');

/** Extrait un libellé lisible du corps d'erreur Mistral (souvent `{"detail":"..."}`). */
export function formatMistralHttpErrorMessage(
  status: number,
  details: string,
): string {
  let detailText = details.trim();
  if (detailText.length > 0) {
    try {
      const parsed = JSON.parse(detailText) as { detail?: unknown };
      if (typeof parsed.detail === 'string') {
        detailText = parsed.detail;
      } else if (parsed.detail != null) {
        detailText = JSON.stringify(parsed.detail);
      }
    } catch {
      // corps non-JSON : on garde le texte brut
    }
  }
  return detailText.length > 0
    ? `Erreur LLM (HTTP ${status}) : ${detailText}`
    : `Erreur LLM (HTTP ${status})`;
}

/**
 * Convertit une erreur du pipeline LLM en `HttpException` à remonter via
 * GraphQL. Loggue le détail pour faciliter le debug serveur.
 */
export function mapLlmErrorToHttp(err: unknown): HttpException {
  if (err instanceof QueueTimeoutError) {
    logger.warn(err.message);
    return new HttpException('Service LLM occupé, réessayez', 504);
  }
  if (err instanceof MistralTimeoutError) {
    logger.warn(err.message);
    return new HttpException("Délai d'attente LLM dépassé", 504);
  }
  if (err instanceof MistralHttpError) {
    logger.error(`Mistral HTTP ${err.status} : ${err.details}`);
    if (err.status >= 500) {
      return new HttpException('Service LLM indisponible', 502);
    }
    const message = formatMistralHttpErrorMessage(err.status, err.details);
    const httpStatus = err.status === 429 ? 429 : 502;
    return new HttpException(message, httpStatus);
  }
  if (err instanceof MistralResponseParseError) {
    logger.error(
      `Réponse LLM non parseable : ${err.message}${
        err.rawContent ? `\n--- contenu reçu ---\n${err.rawContent}` : ''
      }`,
    );
    return new HttpException('Réponse LLM invalide', 502);
  }
  if (err instanceof ZodError) {
    logger.error(
      `Réponse LLM invalide vs schéma Zod : ${JSON.stringify(err.issues)}`,
    );
    return new HttpException('Réponse LLM invalide', 502);
  }
  if (err instanceof HttpException) {
    return err;
  }
  logger.error(
    `Erreur LLM inattendue : ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`,
  );
  return new InternalServerErrorException('Erreur LLM interne');
}
