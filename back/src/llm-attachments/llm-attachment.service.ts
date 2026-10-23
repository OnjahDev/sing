import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { LlmAttachment, LlmAttachmentLanguage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MistralFilesClient } from '../mistral/mistral-files.client';

export type { LlmAttachmentLanguage };

/** Vue exposée (la colonne `ocrMarkdown` reste interne — on n'expose que sa présence). */
export type LlmAttachmentView = {
  id: string;
  filename: string;
  mimetype: string | null;
  bytes: number | null;
  enabled: boolean;
  hasOcrCache: boolean;
  language: LlmAttachmentLanguage;
  createdAt: Date;
};

/** Locale de génération (ex. fr-FR, en-GB) → langue pièce jointe. */
export function localeToAttachmentLanguage(
  locale: string,
): LlmAttachmentLanguage {
  return locale.toLowerCase().startsWith('en') ? 'EN' : 'FR';
}

export type OcrDownload = { filename: string; markdown: string };

function toView(row: LlmAttachment): LlmAttachmentView {
  return {
    id: row.id,
    filename: row.filename,
    mimetype: row.mimetype,
    bytes: row.bytes,
    enabled: row.enabled,
    hasOcrCache: row.ocrMarkdown != null && row.ocrMarkdown.length > 0,
    language: row.language,
    createdAt: row.createdAt,
  };
}

/**
 * Gestion des pièces jointes LLM : registre applicatif (table `expo_llm_attachment`)
 * au-dessus de la Files API Mistral. La table porte l'état que Mistral n'a pas
 * (`enabled`, scoping projet) + un cache OCR paresseux.
 */
@Injectable()
export class LlmAttachmentService {
  private readonly logger = new Logger(LlmAttachmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: MistralFilesClient,
  ) {}

  async list(sessionId: string): Promise<LlmAttachmentView[]> {
    const rows = await this.prisma.llmAttachment.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toView);
  }

  /** Upload sur Mistral (purpose=ocr) puis enregistrement (désactivé par défaut). */
  async upload(
    sessionId: string,
    filename: string,
    buffer: Buffer,
    mimetype: string | undefined,
    language: LlmAttachmentLanguage = 'FR',
  ): Promise<LlmAttachmentView> {
    const uploaded = await this.files.upload(filename, buffer, mimetype);
    const row = await this.prisma.llmAttachment.create({
      data: {
        sessionId,
        mistralFileId: uploaded.id,
        filename: uploaded.filename,
        mimetype: uploaded.mimetype,
        bytes: uploaded.bytes,
        enabled: false,
        language,
      },
    });
    this.logger.log(
      `Pièce jointe enregistrée : ${row.filename} (file_id=${row.mistralFileId})`,
    );
    return toView(row);
  }

  async setEnabled(
    sessionId: string,
    id: string,
    enabled: boolean,
  ): Promise<LlmAttachmentView> {
    await this.ensureExists(sessionId, id);
    const row = await this.prisma.llmAttachment.update({
      where: { id },
      data: { enabled },
    });
    return toView(row);
  }

  async setLanguage(
    sessionId: string,
    id: string,
    language: LlmAttachmentLanguage,
  ): Promise<LlmAttachmentView> {
    await this.ensureExists(sessionId, id);
    const row = await this.prisma.llmAttachment.update({
      where: { id },
      data: { language },
    });
    return toView(row);
  }

  /** Suppression côté Mistral (best-effort) puis suppression de la ligne. */
  async delete(sessionId: string, id: string): Promise<void> {
    const row = await this.ensureExists(sessionId, id);
    await this.files.delete(row.mistralFileId);
    await this.prisma.llmAttachment.delete({ where: { id } });
    this.logger.log(`Pièce jointe supprimée : ${row.filename} (${id})`);
  }

  /** Markdown OCR : sert le cache si présent, sinon OCR via Mistral puis met en cache. */
  async getOcrMarkdown(sessionId: string, id: string): Promise<OcrDownload> {
    const row = await this.ensureExists(sessionId, id);
    if (row.ocrMarkdown != null && row.ocrMarkdown.length > 0) {
      return { filename: row.filename, markdown: row.ocrMarkdown };
    }
    const markdown = await this.files.ocr(row.mistralFileId);
    await this.prisma.llmAttachment.update({
      where: { id },
      data: { ocrMarkdown: markdown },
    });
    return { filename: row.filename, markdown };
  }

  /**
   * URLs signées pour les pièces jointes actives dont la langue correspond à la
   * génération (la liste admin affiche toutes les pièces jointes sans filtre).
   */
  async getEnabledSignedUrls(
    sessionId: string,
    language: LlmAttachmentLanguage,
  ): Promise<string[]> {
    const rows = await this.prisma.llmAttachment.findMany({
      where: { sessionId, enabled: true, language },
      orderBy: { createdAt: 'asc' },
    });
    const settled = await Promise.allSettled(
      rows.map((row) => this.files.getSignedUrl(row.mistralFileId)),
    );
    const urls: string[] = [];
    settled.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        urls.push(result.value);
      } else {
        // Une pièce jointe en échec (ex. supprimée côté Mistral) ne doit pas casser
        // la génération : on la saute en loggant l'incident.
        this.logger.warn(
          `URL signée indisponible pour ${rows[i].filename} (${rows[i].mistralFileId}) — pièce jointe ignorée`,
        );
      }
    });
    return urls;
  }

  private async ensureExists(
    sessionId: string,
    id: string,
  ): Promise<LlmAttachment> {
    // Scoping par session : un id d'un autre salon est traité comme introuvable
    // (deny cross-session), pas seulement masqué dans la liste.
    const row = await this.prisma.llmAttachment.findFirst({
      where: { id, sessionId },
    });
    if (!row) {
      throw new NotFoundException(`Pièce jointe introuvable : ${id}`);
    }
    return row;
  }
}
