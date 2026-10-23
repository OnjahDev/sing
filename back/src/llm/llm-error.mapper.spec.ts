import { HttpException } from '@nestjs/common';
import { MistralHttpError } from '../mistral/mistral.client';
import {
  formatMistralHttpErrorMessage,
  mapLlmErrorToHttp,
} from './llm-error.mapper';

describe('formatMistralHttpErrorMessage', () => {
  it('extrait detail depuis un corps JSON Mistral', () => {
    expect(
      formatMistralHttpErrorMessage(
        429,
        '{"detail":"web_search rate limit reached."}',
      ),
    ).toBe('Erreur LLM (HTTP 429) : web_search rate limit reached.');
  });

  it('conserve un corps non-JSON', () => {
    expect(formatMistralHttpErrorMessage(400, 'bad request')).toBe(
      'Erreur LLM (HTTP 400) : bad request',
    );
  });
});

describe('mapLlmErrorToHttp', () => {
  it('propage le detail Mistral dans le message GraphQL', () => {
    const http = mapLlmErrorToHttp(
      new MistralHttpError(429, '{"detail":"web_search rate limit reached."}'),
    );
    expect(http).toBeInstanceOf(HttpException);
    expect(http.getStatus()).toBe(429);
    expect(http.message).toBe(
      'Erreur LLM (HTTP 429) : web_search rate limit reached.',
    );
  });
});
