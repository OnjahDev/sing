import { Injectable } from '@nestjs/common';
import { PROMPT_PLACEHOLDERS } from './prompt-placeholders.catalog';

export type PromptPlaceholderPayload = {
  key: string;
  category: string;
  description: string;
};

@Injectable()
export class PromptPlaceholdersService {
  list(): PromptPlaceholderPayload[] {
    return PROMPT_PLACEHOLDERS.map((p) => ({
      key: p.key,
      category: p.category,
      description: p.description,
    }));
  }
}
