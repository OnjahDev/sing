import { GaiaAuthService } from './gaia-auth.service';
import { GaiaClientService } from './gaia-client.service';
import type { GaiaInstanceContext } from './klipso.types';

const CTX: GaiaInstanceContext = {
  instance: 'cmxpsilmotest',
  eventId: '462c91f2-844b-f011-a8d8-005056ace99d',
  baseDomain: 'svc.calypso-event.net',
  basicToken: 'am9objpzZWNyZXQ=',
  devFact: 'EUR',
};

function createClient(): GaiaClientService {
  const auth = {
    getAuthorizationHeader: () => 'Basic am9objpzZWNyZXQ=',
  } as unknown as GaiaAuthService;
  return new GaiaClientService(auth);
}

function respond(status: number, body: string, statusText = ''): typeof fetch {
  return (() =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      statusText,
      text: () => Promise.resolve(body),
    })) as unknown as typeof fetch;
}

describe('GaiaClientService', () => {
  it('conserve le code HTTP quand Gaia répond 401 avec un corps vide', async () => {
    // Cas observé en conditions réelles : `res.json()` levait « Unexpected end of JSON
    // input » et le 401 disparaissait du message.
    await expect(
      createClient().postJson(
        CTX,
        'Basket',
        'Valorize',
        {},
        respond(401, '', 'Unauthorized'),
      ),
    ).rejects.toThrow(
      'Appel Gaia Basket/Valorize échoué (401 Unauthorized) : corps vide',
    );
  });

  it('remonte le code HTTP et un extrait quand le corps est du HTML', async () => {
    await expect(
      createClient().postJson(
        CTX,
        'Basket',
        'Valorize',
        {},
        respond(502, '<html><body>Bad Gateway</body></html>', 'Bad Gateway'),
      ),
    ).rejects.toThrow(/502 Bad Gateway.*corps non JSON/s);
  });

  it('préfère le message d’erreur Gaia quand le corps est du JSON', async () => {
    await expect(
      createClient().postJson(
        CTX,
        'account',
        'getApiKeyAccessToken',
        {},
        respond(
          400,
          JSON.stringify({
            isValid: false,
            error: [{ message: "L'API Key est erronée." }],
          }),
        ),
      ),
    ).rejects.toThrow("L'API Key est erronée.");
  });

  it('signale une réponse 200 illisible au lieu de la prendre pour un succès', async () => {
    await expect(
      createClient().postJson(CTX, 'Basket', 'Valorize', {}, respond(200, '')),
    ).rejects.toThrow(/réponse 200 illisible.*corps vide/s);
  });

  it('refuse une réponse Gaia isValid=false', async () => {
    await expect(
      createClient().postJson(
        CTX,
        'Basket',
        'Valorize',
        {},
        respond(
          200,
          JSON.stringify({ isValid: false, error: [{ message: 'Quota' }] }),
        ),
      ),
    ).rejects.toThrow('Appel Gaia Basket/Valorize invalide : Quota');
  });

  it('renvoie les données quand tout va bien', async () => {
    const data = await createClient().postJson<{ Id: string }[]>(
      CTX,
      'Basket',
      'Valorize',
      {},
      respond(200, JSON.stringify([{ Id: 'abc' }])),
    );
    expect(data).toEqual([{ Id: 'abc' }]);
  });
});
