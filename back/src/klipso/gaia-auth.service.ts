import { Injectable } from '@nestjs/common';
import type { GaiaInstanceContext } from './klipso.types';

/**
 * Résout l'en-tête `Authorization` des appels Gaia.
 *
 * Source unique : le jeton Basic de la session, posé dans la popup « Configurer » en
 * même temps que l'instance. Il n'existe volontairement aucun repli sur une variable
 * d'environnement. Comexposium délivre un compte Gaia **par instance** (23 instances
 * actives), donc une credential globale servirait forcément des instances pour
 * lesquelles elle n'a pas été émise — au premier rang desquelles les instances de
 * production que le datalake écrit automatiquement dans les sessions non configurées.
 *
 * Conséquence : instance et credential proviennent toujours du même enregistrement,
 * saisi d'un seul geste dans la popup « Configurer ». L'invariant est structurel, pas conventionnel.
 */
@Injectable()
export class GaiaAuthService {
  getAuthorizationHeader(ctx: GaiaInstanceContext): string {
    const sessionBasicToken = ctx.basicToken?.trim();
    if (!sessionBasicToken) {
      throw new Error(
        `Identifiants Gaia absents pour l'instance « ${ctx.instance} » : le jeton se saisit dans la popup « Configurer » du salon.`,
      );
    }
    return `Basic ${sessionBasicToken}`;
  }
}
