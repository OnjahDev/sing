import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Exhibitor } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RecommendationCartService } from '../graphql-api/recommendation-cart.service';
import {
  AppSettingService,
  coerceLlmModelTier,
} from '../app-settings/app-setting.service';
import { LlmService } from '../llm/llm.service';
import { mapLlmErrorToHttp } from '../llm/llm-error.mapper';
import {
  LlmAttachmentService,
  localeToAttachmentLanguage,
} from '../llm-attachments/llm-attachment.service';
import { PromptTemplateService } from './prompt-template.service';
import { PromptVariablesBuilder } from './prompt-variables.builder';
import {
  buildMockBrief1,
  buildMockBrief2,
  buildMockPitchContent,
  buildMockRelanceEmail,
} from './commercial-action-plan-mock-content';
import { assembleStructuredContent } from './commercial-action-plan-content.assembler';
import { llmBrief1OutputSchema } from './llm-output-brief1.schema';
import { Brief2NewsPipelineService } from './brief2-news-pipeline.service';
import { SectorSourceDiscoveryService } from './sector-source-discovery.service';
import { llmPitchOutputSchema } from './llm-output-pitch.schema';
import { llmMailOutputSchema } from './llm-output-mail.schema';
import { mailMarkdownToPlainText } from './mail-plain-text.util';
import type { CommercialActionPlanStructuredContent } from './commercial-action-plan-content.types';
import type { CommercialActionPlanRecord } from '../graphql-api/commercial-action-plan.service';
import {
  exhibitorContactDisplayName,
  exhibitorContactEmail,
} from '../lib/exhibitor-contact';
import {
  ExhibitorBriefSetService,
  type ExhibitorBriefSetRecord,
} from './exhibitor-brief-set.service';
import { resolveCallBriefLocale } from './output-locale';

const DEFAULT_MOCK_DELAY_MS = 5_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type GenerateFromCartResult = {
  briefSetId: string;
  content: CommercialActionPlanStructuredContent;
};

/** Brouillon de mail de relance prêt à composer dans la messagerie du commercial. */
export type RelanceEmailDraft = {
  locale: string;
  subject: string;
  body: string;
  /** Email destinataire (null si l'exposant n'a pas de contact renseigné). */
  recipientEmail: string | null;
  recipientName: string;
};

@Injectable()
export class CommercialActionPlanGeneratorService {
  private readonly logger = new Logger(
    CommercialActionPlanGeneratorService.name,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly carts: RecommendationCartService,
    private readonly templates: PromptTemplateService,
    private readonly variables: PromptVariablesBuilder,
    private readonly settings: AppSettingService,
    private readonly llm: LlmService,
    private readonly attachments: LlmAttachmentService,
    private readonly briefSets: ExhibitorBriefSetService,
    private readonly brief2Pipeline: Brief2NewsPipelineService,
    private readonly sectorSourceDiscovery: SectorSourceDiscoveryService,
  ) {}

  async ensureBriefSet(
    exhibitorId: string,
    options?: { locale?: string; force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: exhibitorId.trim(), deleted: false },
    });
    if (!exhibitor) {
      throw new NotFoundException('Exposant introuvable');
    }

    return this.ensureBriefSetForExhibitor(
      exhibitor,
      options?.locale ?? 'fr-FR',
      { force: options?.force === true },
    );
  }

  async ensureBrief1(
    exhibitorId: string,
    options?: { locale?: string; force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: exhibitorId.trim(), deleted: false },
    });
    if (!exhibitor) {
      throw new NotFoundException('Exposant introuvable');
    }

    return this.ensureBrief1ForExhibitor(
      exhibitor,
      options?.locale ?? 'fr-FR',
      { force: options?.force === true },
    );
  }

  async ensureBrief2(
    exhibitorId: string,
    options?: { locale?: string; force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: exhibitorId.trim(), deleted: false },
    });
    if (!exhibitor) {
      throw new NotFoundException('Exposant introuvable');
    }

    return this.ensureBrief2ForExhibitor(
      exhibitor,
      options?.locale ?? 'fr-FR',
      { force: options?.force === true },
    );
  }

  async generateFromCart(
    cartId: string,
    options?: { locale?: string },
  ): Promise<GenerateFromCartResult> {
    const cart = await this.carts.findByIdWithItems(cartId.trim());
    if (!cart) {
      throw new BadRequestException('Panier introuvable');
    }
    if (cart.items.length === 0) {
      throw new BadRequestException(
        'Le panier est vide : ajoutez des produits avant de générer un plan',
      );
    }

    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: cart.exhibitorId, deleted: false },
    });
    if (!exhibitor) {
      throw new BadRequestException('Exposant introuvable');
    }

    const salesperson = await this.prisma.salesperson.findUnique({
      where: { id: cart.salespersonId },
    });

    const locale = options?.locale ?? 'fr-FR';
    const llmMode = await this.settings.getLlmMode();

    const briefSet = await this.ensureCompleteBriefSetForPitch(
      exhibitor,
      locale,
    );

    if (llmMode === 'MOCK') {
      const callBriefLocale = resolveCallBriefLocale(exhibitor);
      const pitchContent = buildMockPitchContent({
        cart,
        exhibitor,
        salesperson,
        briefs: { brief1: briefSet.brief1, brief2: briefSet.brief2 },
        locale: callBriefLocale,
      });

      return {
        briefSetId: briefSet.id,
        content: pitchContent,
      };
    }

    if (!this.llm.isConfigured()) {
      this.logger.error(
        'Mode LIVE demandé mais le provider LLM n’est pas configuré — abort.',
      );
      throw new InternalServerErrorException('LLM non configuré');
    }

    const pitchVars = await this.variables.buildForPitch(
      cart,
      exhibitor,
      salesperson,
      { brief1: briefSet.brief1, brief2: briefSet.brief2 },
      { locale },
    );
    const pitchSystemPrompt = await this.templates.loadSystemPrompt(
      pitchVars,
      exhibitor.sessionId,
    );
    const userPitchPrompt = await this.templates.loadUserPitchPrompt(
      pitchVars,
      exhibitor.sessionId,
    );

    if (process.env.NODE_ENV !== 'production') {
      this.logger.debug(
        `Prompt pitch system (${pitchSystemPrompt.length} chars), user (${userPitchPrompt.length} chars)`,
      );
    }

    const callBriefLocale = resolveCallBriefLocale(exhibitor);
    const pitchAttachments = await this.attachments.getEnabledSignedUrls(
      exhibitor.sessionId,
      localeToAttachmentLanguage(callBriefLocale),
    );

    try {
      const pitchOutput = await this.llm.generate({
        systemPrompt: pitchSystemPrompt,
        userPrompt: userPitchPrompt,
        schema: llmPitchOutputSchema,
        attachments: pitchAttachments,
        webSearch: false,
      });

      const content = assembleStructuredContent({
        llmOutput: {
          schemaVersion: pitchOutput.schemaVersion,
          locale: pitchOutput.locale,
          brief1: briefSet.brief1,
          brief2: briefSet.brief2,
          brief3: pitchOutput.brief3,
        },
        cart,
        exhibitor,
        salesperson,
        locale,
      });

      return {
        briefSetId: briefSet.id,
        content,
      };
    } catch (err) {
      throw mapLlmErrorToHttp(err);
    }
  }

  /**
   * Génère le brouillon du mail de relance (Brief 4) à partir d'un brief d'appel
   * déjà généré. Les produits proviennent du plan (panier figé au moment de la
   * génération du brief), les briefs 1/2 sont réutilisés s'ils existent (jamais
   * régénérés), et l'email destinataire vient de la fiche exposant.
   */
  async generateRelanceEmailFromPlan(
    plan: CommercialActionPlanRecord,
    options?: { locale?: string },
  ): Promise<RelanceEmailDraft> {
    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: plan.exhibitorId, deleted: false },
    });
    if (!exhibitor) {
      throw new BadRequestException('Exposant introuvable');
    }

    const salesperson = await this.prisma.salesperson.findUnique({
      where: { id: plan.salespersonId },
    });

    const interfaceLocale = options?.locale ?? 'fr-FR';
    const callBriefLocale = resolveCallBriefLocale(exhibitor);

    const products = plan.products.map((p) => ({
      productId: p.productId,
      nameFr: p.nameFr,
      nameEn: p.nameEn,
    }));

    // Brief 1/2 réutilisés s'ils existent déjà (jamais régénérés pour le mail).
    const briefSet = await this.briefSets.findByExhibitorAndLocale(
      exhibitor.id,
      interfaceLocale,
    );
    const briefs = {
      brief1: briefSet?.brief1 ?? '',
      brief2: briefSet?.brief2 ?? '',
    };

    const recipientEmail = exhibitorContactEmail(exhibitor);
    const recipientName = exhibitorContactDisplayName(exhibitor);

    const llmMode = await this.settings.getLlmMode();

    if (llmMode === 'MOCK') {
      const mock = buildMockRelanceEmail({
        exhibitor,
        salesperson,
        products,
        contactDisplayName: recipientName,
        locale: callBriefLocale,
      });
      return {
        locale: callBriefLocale,
        subject: mock.subject,
        body: mock.body,
        recipientEmail: recipientEmail || null,
        recipientName,
      };
    }

    if (!this.llm.isConfigured()) {
      this.logger.error(
        'Mode LIVE demandé mais le provider LLM n’est pas configuré — abort.',
      );
      throw new InternalServerErrorException('LLM non configuré');
    }

    const mailVars = await this.variables.buildForMail(
      products,
      exhibitor,
      salesperson,
      briefs,
    );
    const systemPrompt = await this.templates.loadSystemPrompt(
      mailVars,
      exhibitor.sessionId,
    );
    const userMailPrompt = await this.templates.loadUserMailPrompt(
      mailVars,
      exhibitor.sessionId,
    );

    const mailAttachments = await this.attachments.getEnabledSignedUrls(
      exhibitor.sessionId,
      localeToAttachmentLanguage(callBriefLocale),
    );

    try {
      const mailOutput = await this.llm.generate({
        systemPrompt,
        userPrompt: userMailPrompt,
        schema: llmMailOutputSchema,
        attachments: mailAttachments,
        webSearch: false,
      });

      return {
        locale: mailOutput.locale || callBriefLocale,
        subject: mailMarkdownToPlainText(mailOutput.mail.subject),
        body: mailMarkdownToPlainText(mailOutput.mail.body),
        recipientEmail: recipientEmail || null,
        recipientName,
      };
    } catch (err) {
      throw mapLlmErrorToHttp(err);
    }
  }

  private async ensureBriefSetForExhibitor(
    exhibitor: Exhibitor,
    locale: string,
    options?: { force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const force = options?.force === true;
    const [, record] = await Promise.all([
      this.ensureBrief1ForExhibitor(exhibitor, locale, { force }),
      this.ensureBrief2ForExhibitor(exhibitor, locale, { force }),
    ]);
    return record;
  }

  /**
   * Garantit brief 1 puis brief 2 avant un pitch : génère ce qui manque ou est obsolète,
   * relit le set en base et refuse le pitch si un brief reste vide.
   */
  private async ensureCompleteBriefSetForPitch(
    exhibitor: Exhibitor,
    locale: string,
  ): Promise<ExhibitorBriefSetRecord> {
    const existing = await this.briefSets.findByExhibitorAndLocale(
      exhibitor.id,
      locale,
    );
    const needsBrief1 = !existing?.brief1?.trim();
    const needsBrief2 = !existing?.brief2?.trim();

    if (needsBrief1 || needsBrief2) {
      this.logger.log(
        `Briefs contexte incomplets pour exposant ${exhibitor.id} (${locale}) — génération brief1 et brief2 en parallèle avant le pitch`,
      );
    }

    await Promise.all([
      this.ensureBrief1ForExhibitor(exhibitor, locale),
      this.ensureBrief2ForExhibitor(exhibitor, locale),
    ]);

    const briefSet =
      (await this.briefSets.findByExhibitorAndLocale(exhibitor.id, locale)) ??
      null;

    if (!briefSet?.brief1?.trim() || !briefSet?.brief2?.trim()) {
      throw new BadRequestException(
        'Les briefs contexte (priorisation et actualités) doivent être générés avant le brief d’appel. Réessayez dans quelques instants.',
      );
    }

    return briefSet;
  }

  private async ensureBrief1ForExhibitor(
    exhibitor: Exhibitor,
    locale: string,
    options?: { force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const activePromptIds = await this.settings.getActivePromptIds(
      exhibitor.sessionId,
    );
    const briefPromptIds = {
      systemPromptId: activePromptIds.systemPromptId,
      userBrief1PromptId: activePromptIds.userBrief1PromptId,
      userBrief2PromptId: activePromptIds.userBrief2PromptId,
    };
    const force = options?.force === true;

    if (!force) {
      const reusable = await this.briefSets.findReusableBrief1(
        exhibitor.id,
        locale,
        briefPromptIds,
      );
      if (reusable) {
        this.logger.debug(
          `Réutilisation brief1 ExhibitorBriefSet ${reusable.id} pour exposant ${exhibitor.id}`,
        );
        return reusable;
      }
    } else {
      this.logger.debug(
        `Régénération forcée brief1 pour exposant ${exhibitor.id}`,
      );
    }

    const llmMode = await this.settings.getLlmMode();

    if (llmMode === 'MOCK') {
      await this.mockDelay();
      const brief1 = buildMockBrief1({
        exhibitor,
        locale,
      });
      return this.briefSets.upsert({
        exhibitorId: exhibitor.id,
        locale,
        brief1,
        sourceSystemPromptId: activePromptIds.systemPromptId,
        sourceUserBrief1PromptId: activePromptIds.userBrief1PromptId,
      });
    }

    if (!this.llm.isConfigured()) {
      this.logger.error(
        'Mode LIVE demandé mais le provider LLM n’est pas configuré — abort.',
      );
      throw new InternalServerErrorException('LLM non configuré');
    }

    const contextVars = await this.variables.buildForExhibitorContext(
      exhibitor,
      { locale },
    );
    const systemPrompt = await this.templates.loadSystemPrompt(
      contextVars,
      exhibitor.sessionId,
    );
    const userBrief1Prompt = await this.templates.loadUserBrief1Prompt(
      contextVars,
      exhibitor.sessionId,
    );

    const attachmentLanguage = localeToAttachmentLanguage(locale);
    const contextAttachments = await this.attachments.getEnabledSignedUrls(
      exhibitor.sessionId,
      attachmentLanguage,
    );

    try {
      const brief1Output = await this.llm.generate({
        systemPrompt,
        userPrompt: userBrief1Prompt,
        schema: llmBrief1OutputSchema,
        attachments: contextAttachments,
        webSearch: false,
      });

      return this.briefSets.upsert({
        exhibitorId: exhibitor.id,
        locale,
        brief1: brief1Output.brief1,
        sourceSystemPromptId: activePromptIds.systemPromptId,
        sourceUserBrief1PromptId: activePromptIds.userBrief1PromptId,
      });
    } catch (err) {
      throw mapLlmErrorToHttp(err);
    }
  }

  private async ensureBrief2ForExhibitor(
    exhibitor: Exhibitor,
    locale: string,
    options?: { force?: boolean },
  ): Promise<ExhibitorBriefSetRecord> {
    const activePromptIds = await this.settings.getActivePromptIds(
      exhibitor.sessionId,
    );
    const briefPromptIds = {
      systemPromptId: activePromptIds.systemPromptId,
      userBrief1PromptId: activePromptIds.userBrief1PromptId,
      userBrief2PromptId: activePromptIds.userBrief2PromptId,
    };
    const force = options?.force === true;

    if (!force) {
      const reusable = await this.briefSets.findReusableBrief2(
        exhibitor.id,
        locale,
        briefPromptIds,
      );
      if (reusable) {
        this.logger.debug(
          `Réutilisation brief2 ExhibitorBriefSet ${reusable.id} pour exposant ${exhibitor.id}`,
        );
        return reusable;
      }
    } else {
      this.logger.debug(
        `Régénération forcée brief2 pour exposant ${exhibitor.id}`,
      );
    }

    const llmMode = await this.settings.getLlmMode();

    if (llmMode === 'MOCK') {
      await this.mockDelay();
      const brief2 = buildMockBrief2({ locale });
      return this.briefSets.upsert({
        exhibitorId: exhibitor.id,
        locale,
        brief2,
        sourceSystemPromptId: activePromptIds.systemPromptId,
        sourceUserBrief2PromptId: activePromptIds.userBrief2PromptId,
      });
    }

    if (!this.llm.isConfigured()) {
      this.logger.error(
        'Mode LIVE demandé mais le provider LLM n’est pas configuré — abort.',
      );
      throw new InternalServerErrorException('LLM non configuré');
    }

    const contextVars = await this.variables.buildForExhibitorContext(
      exhibitor,
      { locale },
    );
    const systemPrompt = await this.templates.loadSystemPrompt(
      contextVars,
      exhibitor.sessionId,
    );

    // Configuration de recherche d'actualités propre au salon (éditable en /admin) :
    // presse pro, mots-clés d'enrichissement, fraîcheur et nombre d'articles. Absente
    // (session introuvable) → le pipeline retombe sur ses défauts historiques.
    const newsConfig = await this.prisma.expoSession.findUnique({
      where: { id: exhibitor.sessionId },
      select: {
        sector: true,
        salonName: true,
        displayName: true,
        newsSearchDomains: true,
        newsMaxAgeDays: true,
        newsMaxArticles: true,
        newsNameStopwords: true,
        newsMinConfidence: true,
        salonWebsiteUrl: true,
        newsModelTier: true,
        sectorSourcesDiscoveredAt: true,
      },
    });

    // Découverte auto (lazy) des sources fiables du secteur : au 1er Brief 2 d'un
    // salon dont l'allowlist est vide et jamais tentée, on la remplit avant de
    // rédiger (cf. SectorSourceDiscoveryService). Ne fait jamais échouer le brief.
    let searchDomains = newsConfig?.newsSearchDomains ?? [];
    if (
      newsConfig != null &&
      searchDomains.length === 0 &&
      newsConfig.sectorSourcesDiscoveredAt == null
    ) {
      searchDomains = await this.sectorSourceDiscovery.ensureForSession(
        exhibitor.sessionId,
        {
          sector: newsConfig.sector ?? null,
          salonName: newsConfig.salonName ?? '',
          displayName: newsConfig.displayName ?? '',
          salonWebsiteUrl: newsConfig.salonWebsiteUrl ?? null,
          locale,
        },
      );
    }

    try {
      const pipelineResult = await this.brief2Pipeline.generate({
        systemPrompt,
        // Rédaction pilotée par le prompt USER_BRIEF2 éditable (+ articles injectés).
        renderWritePrompt: (articlesBlock) =>
          this.templates.renderBrief2Editorial(
            contextVars,
            articlesBlock,
            exhibitor.sessionId,
          ),
        locale,
        exhibitorName: exhibitor.companyName,
        sector: newsConfig?.sector ?? undefined,
        searchDomains,
        maxAgeDays: newsConfig?.newsMaxAgeDays,
        maxArticles: newsConfig?.newsMaxArticles,
        nameStopwords: newsConfig?.newsNameStopwords,
        minConfidence: newsConfig?.newsMinConfidence,
        salonWebsiteUrl: newsConfig?.salonWebsiteUrl ?? undefined,
        modelTier: coerceLlmModelTier(newsConfig?.newsModelTier),
      });

      return this.briefSets.upsert({
        exhibitorId: exhibitor.id,
        locale,
        brief2: pipelineResult.brief2,
        sourceSystemPromptId: activePromptIds.systemPromptId,
        sourceUserBrief2PromptId: activePromptIds.userBrief2PromptId,
      });
    } catch (err) {
      throw mapLlmErrorToHttp(err);
    }
  }

  private async mockDelay(): Promise<void> {
    const delayMs = Number(
      process.env.LLM_MOCK_DELAY_MS ?? DEFAULT_MOCK_DELAY_MS,
    );
    await sleep(
      Number.isFinite(delayMs) && delayMs >= 0
        ? delayMs
        : DEFAULT_MOCK_DELAY_MS,
    );
  }
}
