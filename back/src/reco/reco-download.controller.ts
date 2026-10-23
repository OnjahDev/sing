import fs from 'node:fs';
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthScopeService } from '../auth-scope/auth-scope.service';
import { PrismaService } from '../prisma/prisma.service';

/** Téléchargement des CSV produits par un job (admin/manager). */
@Controller('api/reco-jobs')
export class RecoDownloadController {
  constructor(
    private readonly authScope: AuthScopeService,
    private readonly prisma: PrismaService,
  ) {}

  @Get(':id/:file')
  async download(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
    @Param('file') file: string,
  ): Promise<void> {
    const scope = await this.authScope.resolveScope(req.headers);
    if (!scope) {
      throw new UnauthorizedException('Authentification requise');
    }
    if (scope.role === 'SALES') {
      throw new ForbiddenException(
        'Accès réservé aux managers et administrateurs',
      );
    }

    const job = await this.prisma.recoJob.findUnique({ where: { id } });
    if (!job) {
      throw new NotFoundException('Job introuvable');
    }

    // file contraint à 2 valeurs ; le chemin vient de la base (pas de traversal).
    let filePath: string | null = null;
    if (file === 'recommendations.csv') {
      filePath = job.recommendationsPath;
    } else if (file === 'priorisation.csv') {
      filePath = job.priorisationPath;
    } else {
      throw new BadRequestException('Fichier invalide');
    }
    if (!filePath || !fs.existsSync(filePath)) {
      throw new NotFoundException('Fichier non disponible');
    }

    res
      .status(200)
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${file}"`)
      .send(fs.readFileSync(filePath));
  }
}
