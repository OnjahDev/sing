import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type ExhibitorBriefSetRecord = {
  id: string;
  exhibitorId: string;
  locale: string;
  brief1: string;
  brief2: string;
  sourceSystemPromptId: string;
  sourceUserBrief1PromptId: string;
  sourceUserBrief2PromptId: string;
  generatedAt: Date;
  updatedAt: Date;
};

export type ActiveBriefPromptIds = {
  systemPromptId: string;
  userBrief1PromptId: string;
  userBrief2PromptId: string;
};

type ExhibitorBriefSetDelegate = {
  findUnique: (args: {
    where: { exhibitorId_locale: { exhibitorId: string; locale: string } };
  }) => Promise<ExhibitorBriefSetRecord | null>;
  upsert: (args: {
    where: { exhibitorId_locale: { exhibitorId: string; locale: string } };
    create: {
      exhibitorId: string;
      locale: string;
      brief1: string;
      brief2: string;
      sourceSystemPromptId: string;
      sourceUserBrief1PromptId: string;
      sourceUserBrief2PromptId: string;
    };
    update: {
      brief1?: string;
      brief2?: string;
      sourceSystemPromptId?: string;
      sourceUserBrief1PromptId?: string;
      sourceUserBrief2PromptId?: string;
      generatedAt: Date;
    };
  }) => Promise<ExhibitorBriefSetRecord>;
};

@Injectable()
export class ExhibitorBriefSetService {
  constructor(private readonly prisma: PrismaService) {}

  private briefSets(): ExhibitorBriefSetDelegate {
    return (
      this.prisma as unknown as { exhibitorBriefSet: ExhibitorBriefSetDelegate }
    ).exhibitorBriefSet;
  }

  async findByExhibitorAndLocale(
    exhibitorId: string,
    locale: string,
  ): Promise<ExhibitorBriefSetRecord | null> {
    return this.briefSets().findUnique({
      where: {
        exhibitorId_locale: { exhibitorId, locale },
      },
    });
  }

  async findReusableBrief1(
    exhibitorId: string,
    locale: string,
    activePromptIds: ActiveBriefPromptIds,
  ): Promise<ExhibitorBriefSetRecord | null> {
    const row = await this.findByExhibitorAndLocale(exhibitorId, locale);
    if (!row) {
      return null;
    }
    if (
      row.sourceSystemPromptId !== activePromptIds.systemPromptId ||
      row.sourceUserBrief1PromptId !== activePromptIds.userBrief1PromptId ||
      !row.brief1.trim()
    ) {
      return null;
    }
    return row;
  }

  async findReusableBrief2(
    exhibitorId: string,
    locale: string,
    activePromptIds: ActiveBriefPromptIds,
  ): Promise<ExhibitorBriefSetRecord | null> {
    const row = await this.findByExhibitorAndLocale(exhibitorId, locale);
    if (!row) {
      return null;
    }
    if (
      row.sourceSystemPromptId !== activePromptIds.systemPromptId ||
      row.sourceUserBrief2PromptId !== activePromptIds.userBrief2PromptId ||
      !row.brief2.trim()
    ) {
      return null;
    }
    return row;
  }

  async upsert(params: {
    exhibitorId: string;
    locale: string;
    brief1?: string;
    brief2?: string;
    sourceSystemPromptId: string;
    sourceUserBrief1PromptId?: string;
    sourceUserBrief2PromptId?: string;
  }): Promise<ExhibitorBriefSetRecord> {
    const existing = await this.findByExhibitorAndLocale(
      params.exhibitorId,
      params.locale,
    );

    const brief1 = params.brief1 ?? existing?.brief1 ?? '';
    const brief2 = params.brief2 ?? existing?.brief2 ?? '';
    const sourceUserBrief1PromptId =
      params.sourceUserBrief1PromptId ??
      existing?.sourceUserBrief1PromptId ??
      '';
    const sourceUserBrief2PromptId =
      params.sourceUserBrief2PromptId ??
      existing?.sourceUserBrief2PromptId ??
      '';

    return this.briefSets().upsert({
      where: {
        exhibitorId_locale: {
          exhibitorId: params.exhibitorId,
          locale: params.locale,
        },
      },
      create: {
        exhibitorId: params.exhibitorId,
        locale: params.locale,
        brief1,
        brief2,
        sourceSystemPromptId: params.sourceSystemPromptId,
        sourceUserBrief1PromptId,
        sourceUserBrief2PromptId,
      },
      update: {
        brief1,
        brief2,
        sourceSystemPromptId: params.sourceSystemPromptId,
        sourceUserBrief1PromptId,
        sourceUserBrief2PromptId,
        generatedAt: new Date(),
      },
    });
  }
}
