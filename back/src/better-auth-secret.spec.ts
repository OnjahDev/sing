import {
  MIN_BETTER_AUTH_SECRET_LENGTH,
  resolveBetterAuthSecret,
} from './better-auth-secret';

describe('resolveBetterAuthSecret', () => {
  const valid = 'x'.repeat(MIN_BETTER_AUTH_SECRET_LENGTH);

  it('renvoie un secret suffisamment long', () => {
    expect(resolveBetterAuthSecret({ BETTER_AUTH_SECRET: valid })).toBe(valid);
  });

  it('tolère les espaces autour de la valeur', () => {
    expect(resolveBetterAuthSecret({ BETTER_AUTH_SECRET: ` ${valid} ` })).toBe(
      valid,
    );
  });

  it('refuse un secret absent', () => {
    expect(() => resolveBetterAuthSecret({})).toThrow(/manquant/i);
  });

  it('refuse un secret vide ou blanc', () => {
    expect(() => resolveBetterAuthSecret({ BETTER_AUTH_SECRET: '  ' })).toThrow(
      /manquant/i,
    );
  });

  it('refuse le fallback historique du code', () => {
    expect(() =>
      resolveBetterAuthSecret({ BETTER_AUTH_SECRET: 'dev-secret-change-me' }),
    ).toThrow(/valeur d'exemple/);
  });

  it('refuse la valeur d’exemple de .env.example', () => {
    expect(() =>
      resolveBetterAuthSecret({
        BETTER_AUTH_SECRET: 'change-me-use-at-least-32-random-characters-ok!!',
      }),
    ).toThrow(/valeur d'exemple/);
  });

  it('refuse un secret trop court', () => {
    expect(() =>
      resolveBetterAuthSecret({ BETTER_AUTH_SECRET: 'trop-court' }),
    ).toThrow(new RegExp(`au moins ${MIN_BETTER_AUTH_SECRET_LENGTH}`));
  });
});
