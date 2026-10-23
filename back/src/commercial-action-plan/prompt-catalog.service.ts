import { Injectable } from '@nestjs/common';
import type { AppPromptType } from '../app-settings/app-setting.service';
import { PromptService } from '../app-settings/prompt.service';
import { PromptPlaceholdersService } from './prompt-placeholders.service';

export type PromptCatalogResult = {
  prompts: Array<{
    id: string;
    name: string;
    description: string;
    filename: string;
    content: string;
  }>;
  placeholders: Array<{
    key: string;
    category: string;
    description: string;
  }>;
};

const CATALOG_ENTRIES: Array<{
  catalogId: string;
  type: AppPromptType;
  filename: string;
  fallbackDescription: string;
}> = [
  {
    catalogId: 'system',
    type: 'SYSTEM',
    filename: 'system.md',
    fallbackDescription: 'Méta-prompt : rôle, vocabulaire, règles transverses',
  },
  {
    catalogId: 'action-plan.user-brief1',
    type: 'USER_BRIEF1',
    filename: 'action-plan.user-brief1.md',
    fallbackDescription: 'Prompt utilisateur brief 1 : priorisation exposant',
  },
  {
    catalogId: 'action-plan.user-brief2',
    type: 'USER_BRIEF2',
    filename: 'action-plan.user-brief2.md',
    fallbackDescription: 'Prompt utilisateur brief 2 : actualités exposant',
  },
  {
    catalogId: 'action-plan.user-pitch',
    type: 'USER_PITCH',
    filename: 'action-plan.user-pitch.md',
    fallbackDescription:
      'Prompt utilisateur pitch : panier, briefs contexte injectés, brief 3',
  },
  {
    catalogId: 'action-plan.user-mail',
    type: 'USER_MAIL',
    filename: 'action-plan.user-mail.md',
    fallbackDescription:
      'Prompt utilisateur mail : mail de relance commercial (objet + corps)',
  },
];

@Injectable()
export class PromptCatalogService {
  constructor(
    private readonly prompts: PromptService,
    private readonly placeholders: PromptPlaceholdersService,
  ) {}

  async loadCatalog(sessionId: string): Promise<PromptCatalogResult> {
    const catalogPrompts = await Promise.all(
      CATALOG_ENTRIES.map(async (meta) => {
        const prompt = await this.prompts.getDefault(meta.type, sessionId);
        return {
          id: meta.catalogId,
          name: prompt.name,
          description: prompt.description ?? meta.fallbackDescription,
          filename: meta.filename,
          content: prompt.content,
        };
      }),
    );

    return {
      prompts: catalogPrompts,
      placeholders: this.placeholders.list(),
    };
  }
}
