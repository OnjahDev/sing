import { BadRequestException } from '@nestjs/common';
import {
  encodeGaiaBasicToken,
  resolveKlipsoBasicTokenFromInput,
} from './gaia-basic-token';

describe('encodeGaiaBasicToken', () => {
  it('encode login:password en Base64 UTF-8', () => {
    expect(encodeGaiaBasicToken('user@example.com', 's3cret')).toBe(
      Buffer.from('user@example.com:s3cret', 'utf8').toString('base64'),
    );
  });

  it('refuse un login contenant « : »', () => {
    expect(() => encodeGaiaBasicToken('foo:bar', 'secret')).toThrow(
      BadRequestException,
    );
  });
});

describe('resolveKlipsoBasicTokenFromInput', () => {
  it('encode les identifiants et les fait gagner sur un jeton collé', () => {
    const encoded = encodeGaiaBasicToken('user@example.com', 'secret');
    expect(
      resolveKlipsoBasicTokenFromInput({
        klipsoBasicLogin: 'user@example.com',
        klipsoBasicPassword: 'secret',
        klipsoBasicToken: 'SHOULD_BE_IGNORED',
      }),
    ).toBe(encoded);
  });

  it('refuse un login sans mot de passe', () => {
    expect(() =>
      resolveKlipsoBasicTokenFromInput({
        klipsoBasicLogin: 'user@example.com',
      }),
    ).toThrow(BadRequestException);
  });

  it('refuse un mot de passe sans login', () => {
    expect(() =>
      resolveKlipsoBasicTokenFromInput({
        klipsoBasicPassword: 'secret',
      }),
    ).toThrow(BadRequestException);
  });

  it('conserve un jeton collé si les identifiants sont absents', () => {
    expect(
      resolveKlipsoBasicTokenFromInput({
        klipsoBasicToken: '  BASE64TOKEN  ',
      }),
    ).toBe('BASE64TOKEN');
  });

  it('retourne null pour effacer le jeton', () => {
    expect(
      resolveKlipsoBasicTokenFromInput({ klipsoBasicToken: null }),
    ).toBeNull();
  });

  it('retourne undefined si rien n’est envoyé', () => {
    expect(resolveKlipsoBasicTokenFromInput({})).toBeUndefined();
  });
});
