import { GaiaAuthService } from './gaia-auth.service';
import type { GaiaInstanceContext } from './klipso.types';

const ctx = (basicToken?: string | null): GaiaInstanceContext => ({
  instance: 'cmxpsilmotest',
  eventId: '462c91f2-844b-f011-a8d8-005056ace99d',
  baseDomain: 'svc.calypso-event.net',
  devFact: 'EUR',
  basicToken,
});

describe('GaiaAuthService', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('forme l’en-tête Basic à partir du jeton de la session', () => {
    const service = new GaiaAuthService();
    expect(service.getAuthorizationHeader(ctx('am9objpzZWNyZXQ='))).toBe(
      'Basic am9objpzZWNyZXQ=',
    );
  });

  it('refuse explicitement une session sans jeton, en nommant l’instance', () => {
    const service = new GaiaAuthService();
    expect(() => service.getAuthorizationHeader(ctx(null))).toThrow(
      /Identifiants Gaia absents pour l'instance « cmxpsilmotest »/,
    );
  });

  it('traite un jeton vide ou blanc comme absent', () => {
    const service = new GaiaAuthService();
    expect(() => service.getAuthorizationHeader(ctx('   '))).toThrow(
      /Identifiants Gaia absents/,
    );
  });

  /**
   * Régression. Une credential d'environnement servait de repli pour toute session
   * sans jeton — précisément celles dont l'instance est auto-remplie depuis le
   * datalake, qui ne connaît que des instances de production. Un compte Gaia étant
   * délivré par instance, ce repli dirigeait forcément une credential vers une
   * instance pour laquelle elle n'avait pas été émise.
   */
  it('ne se replie sur aucune variable d’environnement', () => {
    process.env.KLIPSO_API_KEY = 'cle-globale';
    process.env.KLIPSO_BASIC_TOKEN = 'dG9rZW4tZ2xvYmFs';
    process.env.KLIPSO_AUTH_MODE = 'basic';
    const service = new GaiaAuthService();
    expect(() => service.getAuthorizationHeader(ctx(null))).toThrow(
      /Identifiants Gaia absents/,
    );
  });
});
