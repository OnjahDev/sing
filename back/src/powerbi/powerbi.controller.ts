import { Controller, Get, Req, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthScopeService } from '../auth-scope/auth-scope.service';
import { PowerbiService } from './powerbi.service';

@Controller('api/powerbi')
export class PowerbiController {
  constructor(
    private readonly authScopeService: AuthScopeService,
    private readonly powerbiService: PowerbiService,
  ) {}

  @Get('vas/embed')
  async vasEmbed(@Req() req: Request) {
    const scope = await this.authScopeService.resolveScope(req.headers);
    if (!scope) {
      throw new UnauthorizedException('Authentification requise');
    }
    return this.powerbiService.getVasEmbedConfig(scope.user.id, req.headers);
  }
}
