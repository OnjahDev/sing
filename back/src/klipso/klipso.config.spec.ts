import { buildGaiaServiceUrl } from './klipso.config';

describe('buildGaiaServiceUrl', () => {
  const baseDomain = 'svc.calypso-event.net';

  it('construit l’URL Gaia de l’instance', () => {
    expect(
      buildGaiaServiceUrl(
        { instance: 'cmxpsilmo', baseDomain },
        'Panier',
        'Save',
      ),
    ).toBe('https://cmxpsilmo.svc.calypso-event.net/cmxpsilmo/Panier/Save');
  });

  it.each(['evil.example/x#', 'evil.example', 'user@evil', 'host:8443'])(
    'refuse une instance qui changerait l’hôte (%s)',
    (instance) => {
      expect(() =>
        buildGaiaServiceUrl({ instance, baseDomain }, 'Panier', 'Save'),
      ).toThrow('Instance Klipso invalide');
    },
  );
});
