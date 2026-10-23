import { Logger } from '@nestjs/common';
import { resolveSavePanier, resolveTraceDryRun } from './klipso.config';
import {
  buildGaiaPostTraceCall,
  logKlipsoGaiaTrace,
} from './klipso-gaia-trace';

describe('klipso-gaia-trace', () => {
  const ctx = {
    instance: 'cmxpsilmo',
    eventId: '462c91f2-844b-f011-a8d8-005056ace99d',
    baseDomain: 'svc.calypso-event.net',
    devFact: 'EUR',
  };

  it('buildGaiaPostTraceCall inclut les headers Gaia attendus', () => {
    const call = buildGaiaPostTraceCall({
      ctx,
      step: 1,
      name: 'Basket/Valorize',
      service: 'Basket',
      verb: 'Valorize',
      clientApp: 'ApiWsBO',
      body: { options: { savePanier: false } },
    });
    expect(call.url).toBe(
      'https://cmxpsilmo.svc.calypso-event.net/cmxpsilmo/Basket/Valorize',
    );
    expect(call.headers['X-GAIA-EventId']).toBe(ctx.eventId);
    expect(call.headers['X-GAIA-ClientApp']).toBe('ApiWsBO');
  });

  it('ne fait jamais figurer le jeton de session dans la trace', () => {
    const call = buildGaiaPostTraceCall({
      ctx: { ...ctx, basicToken: 'am9objpzZWNyZXQ=' },
      step: 1,
      name: 'Basket/Valorize',
      service: 'Basket',
      verb: 'Valorize',
      clientApp: 'ApiWsBO',
      body: {},
    });
    expect(call.headers.Authorization).toBe('Basic <jeton session>');
    expect(JSON.stringify(call)).not.toContain('am9objpzZWNyZXQ=');
  });

  it('logKlipsoGaiaTrace journalise chaque appel planifié', () => {
    const logger = new Logger('test');
    const logSpy = jest
      .spyOn(logger, 'log')
      .mockImplementation(() => undefined);
    logKlipsoGaiaTrace(logger, 'aucun jeton Gaia sur la session', [
      buildGaiaPostTraceCall({
        ctx,
        step: 1,
        name: 'Basket/Valorize',
        service: 'Basket',
        verb: 'Valorize',
        clientApp: 'ApiWsBO',
        body: {},
      }),
    ]);
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(logSpy.mock.calls[0][0]).toContain('trace dry-run');
    expect(logSpy.mock.calls[1][0]).toContain('Basket/Valorize');
    logSpy.mockRestore();
  });
});

describe('resolveTraceDryRun', () => {
  it('n’est activé que par le coupe-circuit d’environnement', () => {
    expect(resolveTraceDryRun({ KLIPSO_TRACE_DRY_RUN: 'true' })).toBe(true);
    expect(resolveTraceDryRun({ KLIPSO_TRACE_DRY_RUN: 'TRUE' })).toBe(true);
  });

  it('est inactif par défaut', () => {
    expect(resolveTraceDryRun({})).toBe(false);
    expect(resolveTraceDryRun({ KLIPSO_TRACE_DRY_RUN: 'false' })).toBe(false);
    expect(resolveTraceDryRun({ KLIPSO_TRACE_DRY_RUN: '1' })).toBe(false);
  });

  // Régression : une session sans jeton basculait en dry-run, donc une erreur de
  // configuration se présentait au commercial comme un devis créé. C'est désormais
  // l'export qui refuse, avec un message en clair (`assertKlipsoConfigured`).
  it('ne bascule plus en dry-run faute de jeton de session', () => {
    expect(resolveTraceDryRun({})).toBe(false);
  });

  // Régression : une credential d'environnement sortait TOUTES les sessions du
  // dry-run d'un coup, y compris celles dont l'instance avait été auto-remplie avec
  // une instance de production par l'enrichissement datalake.
  it('ignore toute credential d’environnement', () => {
    expect(
      resolveTraceDryRun({
        KLIPSO_API_KEY: 'secret',
        KLIPSO_BASIC_TOKEN: 'dG9rZW4=',
        KLIPSO_AUTH_MODE: 'basic',
      }),
    ).toBe(false);
  });
});

describe('resolveSavePanier', () => {
  it('force la persistance réelle en production, sans lire le drapeau', () => {
    // Le défaut étant `false`, un .env.prod sans la variable faisait simuler toute la
    // production : des devis poussés pendant des semaines sans rien chez Klipso, avec
    // un toast vert à chaque fois.
    expect(resolveSavePanier({ NODE_ENV: 'production' })).toBe(true);
    expect(
      resolveSavePanier({
        NODE_ENV: 'production',
        KLIPSO_SAVE_PANIER: 'false',
      }),
    ).toBe(true);
    expect(
      resolveSavePanier({ NODE_ENV: 'production', KLIPSO_SAVE_PANIER: 'True' }),
    ).toBe(true);
  });

  it('reste un levier de test hors production', () => {
    // Staging tourne en NODE_ENV=development (unité systemd), donc y garde la main.
    expect(
      resolveSavePanier({
        NODE_ENV: 'development',
        KLIPSO_SAVE_PANIER: 'true',
      }),
    ).toBe(true);
    expect(
      resolveSavePanier({
        NODE_ENV: 'development',
        KLIPSO_SAVE_PANIER: 'false',
      }),
    ).toBe(false);
    expect(resolveSavePanier({ NODE_ENV: 'development' })).toBe(false);
  });

  it('ne reconnaît que la chaîne « true » hors production', () => {
    expect(resolveSavePanier({ KLIPSO_SAVE_PANIER: '1' })).toBe(false);
    expect(resolveSavePanier({ KLIPSO_SAVE_PANIER: 'TRUE' })).toBe(false);
    expect(resolveSavePanier({})).toBe(false);
  });

  it('se rabat sur la simulation si NODE_ENV est perdu, jamais sur une écriture', () => {
    // Sens de panne voulu : une production sans NODE_ENV simule, elle n'écrit pas
    // par accident chez le client.
    expect(resolveSavePanier({})).toBe(false);
  });
});
