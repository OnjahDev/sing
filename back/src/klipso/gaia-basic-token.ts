import { BadRequestException } from '@nestjs/common';

export function encodeGaiaBasicToken(login: string, password: string): string {
  const trimmedLogin = login.trim();
  if (!trimmedLogin) {
    throw new BadRequestException('Login Gaia manquant.');
  }
  if (trimmedLogin.includes(':')) {
    throw new BadRequestException('Le login Gaia ne doit pas contenir « : ».');
  }
  if (password.length === 0) {
    throw new BadRequestException('Mot de passe Gaia manquant.');
  }
  return Buffer.from(`${trimmedLogin}:${password}`, 'utf8').toString('base64');
}

/**
 * Identifiants en clair → jeton Base64 (prioritaires).
 * Sinon jeton collé tel quel. `undefined` = ne pas toucher ; `null` = effacer.
 */
export function resolveKlipsoBasicTokenFromInput(input: {
  klipsoBasicLogin?: string | null;
  klipsoBasicPassword?: string | null;
  klipsoBasicToken?: string | null;
}): string | null | undefined {
  const login = input.klipsoBasicLogin?.trim() ?? '';
  const password = input.klipsoBasicPassword ?? '';
  const hasLogin = login.length > 0;
  const hasPassword = password.length > 0;

  if (hasLogin !== hasPassword) {
    throw new BadRequestException(
      'Login et mot de passe Gaia doivent être renseignés ensemble.',
    );
  }
  if (hasLogin && hasPassword) {
    return encodeGaiaBasicToken(login, password);
  }

  if (input.klipsoBasicToken === undefined) {
    return undefined;
  }
  if (input.klipsoBasicToken === null) {
    return null;
  }
  const token = input.klipsoBasicToken.trim();
  return token.length > 0 ? token : undefined;
}
