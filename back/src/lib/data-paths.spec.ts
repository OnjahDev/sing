import {
  assertGeneratedDirMatchesSession,
  getDataGeneratedDir,
} from './data-paths';

describe('assertGeneratedDirMatchesSession', () => {
  it('accepte le dossier du salon visé', () => {
    expect(() =>
      assertGeneratedDirMatchesSession(
        '/data/recommender/retromobile-2027/generated',
        'retromobile-2027',
      ),
    ).not.toThrow();
  });

  it('refuse le dossier d’un autre salon (incident du 21/10/2026)', () => {
    expect(() =>
      assertGeneratedDirMatchesSession(
        '/data/recommender/silmo-paris-2026/generated',
        'retromobile-2027',
      ),
    ).toThrow(
      'COMEXPOSIUM_DATA_GENERATED_DIR=/data/recommender/retromobile-2027/generated',
    );
  });

  it('ne contrôle pas un dossier hors convention', () => {
    expect(() =>
      assertGeneratedDirMatchesSession('/tmp/my-generations', 'sia-2027'),
    ).not.toThrow();
  });
});

describe('getDataGeneratedDir', () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
  });

  afterAll(() => {
    process.env = env;
  });

  it('refuse un override qui vise un autre salon que la session courante', () => {
    process.env.COMEXPOSIUM_CURRENT_SESSION = 'RETROMOBILE 2027';
    process.env.COMEXPOSIUM_DATA_GENERATED_DIR =
      '/data/recommender/silmo-paris-2026/generated';
    expect(() => getDataGeneratedDir()).toThrow('retromobile-2027');
  });

  it('garde l’override quand il vise le bon salon', () => {
    process.env.COMEXPOSIUM_CURRENT_SESSION = 'SILMO PARIS 2026';
    process.env.COMEXPOSIUM_DATA_GENERATED_DIR =
      '/data/recommender/silmo-paris-2026/generated';
    expect(getDataGeneratedDir()).toBe(
      '/data/recommender/silmo-paris-2026/generated',
    );
  });
});
