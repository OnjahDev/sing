import { silmoCsvImageToStorageKey } from './silmo-image';

describe('silmoCsvImageToStorageKey', () => {
  it('null/undefined/vide → null', () => {
    expect(silmoCsvImageToStorageKey(null)).toBeNull();
    expect(silmoCsvImageToStorageKey(undefined)).toBeNull();
    expect(silmoCsvImageToStorageKey('')).toBeNull();
    expect(silmoCsvImageToStorageKey('   ')).toBeNull();
  });

  it('retire le préfixe x_Image/', () => {
    expect(silmoCsvImageToStorageKey('x_Image/foo.jpg')).toBe('foo.jpg');
    expect(silmoCsvImageToStorageKey('X_IMAGE/bar.png')).toBe('bar.png');
  });

  it('normalise les antislashs Windows', () => {
    expect(silmoCsvImageToStorageKey('x_Image\\sub\\baz.jpg')).toBe('baz.jpg');
  });

  it('renvoie le basename même sans préfixe', () => {
    expect(silmoCsvImageToStorageKey('foo.jpg')).toBe('foo.jpg');
    expect(silmoCsvImageToStorageKey('a/b/c.png')).toBe('c.png');
  });
});
