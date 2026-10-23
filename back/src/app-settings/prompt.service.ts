import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AppSettingService, type AppPromptType } from './app-setting.service';

export type AppPromptPayload = {
  id: string;
  sessionId: string;
  type: AppPromptType;
  name: string;
  description: string | null;
  content: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type PromptRow = {
  id: string;
  sessionId: string;
  type: AppPromptType;
  name: string;
  description: string | null;
  content: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type PromptDelegate = {
  findMany: (args: {
    where?: { type?: AppPromptType; sessionId?: string };
    orderBy?: Array<Record<string, 'asc' | 'desc'>>;
  }) => Promise<PromptRow[]>;
  findUnique: (args: { where: { id: string } }) => Promise<PromptRow | null>;
  findFirst: (args: {
    where: { type: AppPromptType; isDefault: boolean; sessionId: string };
  }) => Promise<PromptRow | null>;
  create: (args: {
    data: {
      sessionId: string;
      type: AppPromptType;
      name: string;
      description: string | null;
      content: string;
      isDefault: boolean;
    };
  }) => Promise<PromptRow>;
  update: (args: {
    where: { id: string };
    data: {
      name?: string;
      description?: string | null;
      content?: string;
    };
  }) => Promise<PromptRow>;
  delete: (args: { where: { id: string } }) => Promise<PromptRow>;
};

function isPromptType(value: string): value is AppPromptType {
  return (
    value === 'SYSTEM' ||
    value === 'USER_BRIEF1' ||
    value === 'USER_BRIEF2' ||
    value === 'USER_PITCH' ||
    value === 'USER_MAIL'
  );
}

@Injectable()
export class PromptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: AppSettingService,
  ) {}

  private prompts(): PromptDelegate {
    return (this.prisma as unknown as { prompt: PromptDelegate }).prompt;
  }

  async list(
    sessionId: string,
    type?: AppPromptType | null,
  ): Promise<AppPromptPayload[]> {
    const trimmedSessionId = sessionId.trim();
    if (type != null && !isPromptType(type)) {
      throw new BadRequestException(
        `Type de prompt invalide : ${String(type)}`,
      );
    }
    const rows = await this.prompts().findMany({
      where: {
        sessionId: trimmedSessionId,
        ...(type != null ? { type } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return rows;
  }

  async get(id: string): Promise<AppPromptPayload> {
    const trimmedId = id.trim();
    const row = await this.prompts().findUnique({ where: { id: trimmedId } });
    if (!row) {
      throw new NotFoundException(`Prompt introuvable : ${trimmedId}`);
    }
    return row;
  }

  async getDefault(
    type: AppPromptType,
    sessionId: string,
  ): Promise<AppPromptPayload> {
    if (!isPromptType(type)) {
      throw new BadRequestException(
        `Type de prompt invalide : ${String(type)}`,
      );
    }
    const row = await this.prompts().findFirst({
      where: { type, isDefault: true, sessionId: sessionId.trim() },
    });
    if (!row) {
      throw new NotFoundException(
        `Prompt par défaut ${type} manquant pour la session ${sessionId} : lancer le seed`,
      );
    }
    return row;
  }

  async create(params: {
    sessionId: string;
    type: AppPromptType;
    name: string;
    description?: string | null;
    content: string;
  }): Promise<AppPromptPayload> {
    if (!isPromptType(params.type)) {
      throw new BadRequestException(
        `Type de prompt invalide : ${String(params.type)}`,
      );
    }
    const name = params.name.trim();
    const content = params.content;
    if (name.length === 0) {
      throw new BadRequestException('Le nom du prompt est requis');
    }
    if (content.length === 0) {
      throw new BadRequestException('Le contenu du prompt est requis');
    }
    const description = params.description?.trim() ?? null;
    return this.prompts().create({
      data: {
        sessionId: params.sessionId.trim(),
        type: params.type,
        name,
        description: description && description.length > 0 ? description : null,
        content,
        isDefault: false,
      },
    });
  }

  async update(
    id: string,
    sessionId: string,
    params: {
      name?: string | null;
      description?: string | null;
      content?: string | null;
    },
  ): Promise<AppPromptPayload> {
    const trimmedId = id.trim();
    const existing = await this.prompts().findUnique({
      where: { id: trimmedId },
    });
    // NotFound (et non Forbidden) si le prompt appartient à un autre salon :
    // on ne révèle pas son existence hors du salon courant (cloisonnement).
    if (!existing || existing.sessionId !== sessionId.trim()) {
      throw new NotFoundException(`Prompt introuvable : ${trimmedId}`);
    }

    const data: {
      name?: string;
      description?: string | null;
      content?: string;
    } = {};

    if (params.name != null) {
      const name = params.name.trim();
      if (name.length === 0) {
        throw new BadRequestException('Le nom du prompt ne peut pas être vide');
      }
      data.name = name;
    }
    if (params.description !== undefined) {
      const desc = params.description?.trim() ?? null;
      data.description = desc && desc.length > 0 ? desc : null;
    }
    if (params.content != null) {
      if (params.content.length === 0) {
        throw new BadRequestException(
          'Le contenu du prompt ne peut pas être vide',
        );
      }
      data.content = params.content;
    }

    return this.prompts().update({ where: { id: trimmedId }, data });
  }

  async delete(id: string, sessionId: string): Promise<void> {
    const trimmedId = id.trim();
    const existing = await this.prompts().findUnique({
      where: { id: trimmedId },
    });
    // NotFound si le prompt appartient à un autre salon (cf. update ci-dessus).
    if (!existing || existing.sessionId !== sessionId.trim()) {
      throw new NotFoundException(`Prompt introuvable : ${trimmedId}`);
    }
    if (existing.isDefault) {
      throw new ForbiddenException(
        'Le prompt par défaut ne peut pas être supprimé',
      );
    }

    const activeId = await this.settings.getActivePromptId(
      existing.type,
      existing.sessionId,
    );
    if (activeId === trimmedId) {
      const fallback = await this.getDefault(existing.type, existing.sessionId);
      await this.settings.setActivePrompt(
        existing.type,
        fallback.id,
        existing.sessionId,
      );
    }

    await this.prompts().delete({ where: { id: trimmedId } });
  }
}
