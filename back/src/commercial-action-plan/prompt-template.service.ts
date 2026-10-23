import { Injectable, Logger } from '@nestjs/common';
import {
  AppSettingService,
  type AppPromptType,
} from '../app-settings/app-setting.service';
import { PromptService } from '../app-settings/prompt.service';

const PLACEHOLDER_RE = /\{([a-zA-Z0-9_.]+)\}/g;
const MISSING_VALUE = 'n.c.';

/** Placeholder où s'insèrent les articles vérifiés dans le prompt de rédaction Brief 2. */
export const BRIEF2_ARTICLES_PLACEHOLDER = 'actualites_verifiees';

@Injectable()
export class PromptTemplateService {
  private readonly logger = new Logger(PromptTemplateService.name);

  constructor(
    private readonly settings: AppSettingService,
    private readonly prompts: PromptService,
  ) {}

  async loadSystemPrompt(
    vars: Record<string, string>,
    sessionId: string,
  ): Promise<string> {
    return this.applyTemplate(
      await this.loadActiveContent('SYSTEM', sessionId),
      vars,
    );
  }

  async loadUserBrief1Prompt(
    vars: Record<string, string>,
    sessionId: string,
  ): Promise<string> {
    return this.applyTemplate(
      await this.loadActiveContent('USER_BRIEF1', sessionId),
      vars,
    );
  }

  /**
   * Prompt de rédaction Brief 2 = template `USER_BRIEF2` éditable rendu, avec les
   * **articles vérifiés** insérés à l'emplacement `{actualites_verifiees}`. Garde-fou :
   * si l'admin a retiré ce placeholder, les articles sont ajoutés en fin de prompt
   * (la rédaction ne peut jamais se faire « sans articles »).
   */
  async renderBrief2Editorial(
    vars: Record<string, string>,
    articlesBlock: string,
    sessionId: string,
  ): Promise<string> {
    const content = await this.loadActiveContent('USER_BRIEF2', sessionId);
    const hasPlaceholder = content.includes(`{${BRIEF2_ARTICLES_PLACEHOLDER}}`);
    const rendered = this.applyTemplate(content, {
      ...vars,
      [BRIEF2_ARTICLES_PLACEHOLDER]: articlesBlock,
    });
    return hasPlaceholder ? rendered : `${rendered}\n\n${articlesBlock}`;
  }

  async loadUserBrief2Prompt(
    vars: Record<string, string>,
    sessionId: string,
  ): Promise<string> {
    return this.applyTemplate(
      await this.loadActiveContent('USER_BRIEF2', sessionId),
      vars,
    );
  }

  async loadUserPitchPrompt(
    vars: Record<string, string>,
    sessionId: string,
  ): Promise<string> {
    return this.applyTemplate(
      await this.loadActiveContent('USER_PITCH', sessionId),
      vars,
    );
  }

  async loadUserMailPrompt(
    vars: Record<string, string>,
    sessionId: string,
  ): Promise<string> {
    return this.applyTemplate(
      await this.loadActiveContent('USER_MAIL', sessionId),
      vars,
    );
  }

  applyTemplate(content: string, vars: Record<string, string>): string {
    return content.replace(PLACEHOLDER_RE, (_match, key: string) => {
      const value = vars[key];
      if (value === undefined || value.trim() === '') {
        return MISSING_VALUE;
      }
      return value;
    });
  }

  private async loadActiveContent(
    type: AppPromptType,
    sessionId: string,
  ): Promise<string> {
    const activeId = await this.settings
      .getActivePromptId(type, sessionId)
      .catch(() => null);
    if (activeId) {
      try {
        const prompt = await this.prompts.get(activeId);
        return prompt.content;
      } catch {
        this.logger.warn(
          `Prompt actif ${type}=${activeId} introuvable, fallback default`,
        );
      }
    }
    const fallback = await this.prompts.getDefault(type, sessionId);
    return fallback.content;
  }
}
