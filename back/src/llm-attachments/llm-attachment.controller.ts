import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { AuthScopeService } from '../auth-scope/auth-scope.service';
import type { LlmAttachmentLanguage } from '@prisma/client';
import { LlmAttachmentService } from './llm-attachment.service';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 Mo

@Controller('api/admin/attachments')
export class LlmAttachmentController {
  constructor(
    private readonly authScope: AuthScopeService,
    private readonly attachments: LlmAttachmentService,
  ) {}

  /** Upload multipart (champ `file`) → enregistre la pièce jointe (désactivée par défaut). */
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }),
  )
  async upload(
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    await this.requireManagerOrAdmin(req);
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni (champ « file »)');
    }
    // `req.body` is typed `any` by Express; narrow it to a typed record so the
    // field reads are not flagged as unsafe-member-access. The helpers below
    // already accept `unknown` and validate.
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sessionId = requireSessionId(body.sessionId);
    const language = parseUploadLanguage(body.language);
    return this.attachments.upload(
      sessionId,
      file.originalname,
      file.buffer,
      file.mimetype,
      language,
    );
  }

  /** Téléchargement de la version OCR-isée (markdown). */
  @Get(':id/ocr')
  async downloadOcr(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ) {
    await this.requireManagerOrAdmin(req);
    const sessionId = requireSessionId(req.query?.sessionId);
    const { filename, markdown } = await this.attachments.getOcrMarkdown(
      sessionId,
      id,
    );
    res
      .status(200)
      .header('Content-Type', 'text/markdown; charset=utf-8')
      .header(
        'Content-Disposition',
        `attachment; filename="${ocrFilename(filename)}"`,
      )
      .send(markdown);
  }

  /** Calque de la garde GraphQL `requireRoleManagerOrAdmin` pour les routes REST. */
  private async requireManagerOrAdmin(req: Request): Promise<void> {
    const scope = await this.authScope.resolveScope(req.headers);
    if (!scope) {
      throw new UnauthorizedException('Authentification requise');
    }
    if (scope.role === 'SALES') {
      throw new ForbiddenException(
        'Accès réservé aux managers et administrateurs',
      );
    }
  }
}

/** `Catalogue.pdf` → `Catalogue.pdf.md`, en neutralisant les guillemets pour l'entête. */
function ocrFilename(filename: string): string {
  return `${filename.replace(/"/g, '')}.md`;
}

function parseUploadLanguage(raw: unknown): LlmAttachmentLanguage {
  if (raw === 'EN' || raw === 'en') return 'EN';
  return 'FR';
}

/** Identifiant de session obligatoire (scoping par salon des pièces jointes). */
function requireSessionId(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    throw new BadRequestException('Session requise (champ « sessionId »)');
  }
  return value;
}
