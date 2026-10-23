import { ProductType } from '@prisma/client';
import { productTypeFromCode } from './product-type-from-code';

describe('productTypeFromCode', () => {
  it('mappe les préfixes connus', () => {
    expect(productTypeFromCode('PRODSPEC_FOO')).toBe(ProductType.SERVICE);
    expect(productTypeFromCode('PUBSIGNAL_BAR')).toBe(ProductType.MEDIA);
    expect(productTypeFromCode('PUBEDIT_BAZ')).toBe(ProductType.MEDIA);
    expect(productTypeFromCode('PUBWEB_QUX')).toBe(ProductType.MEDIA);
    expect(productTypeFromCode('PUBOBJ_QUUX')).toBe(ProductType.SERVICE);
    expect(productTypeFromCode('WEBEDIT_X')).toBe(ProductType.MEDIA);
    expect(productTypeFromCode('REM-XYZ')).toBe(ProductType.OTHER);
  });

  it('retombe sur OTHER pour les préfixes inconnus', () => {
    expect(productTypeFromCode('UNKNOWN_FOO')).toBe(ProductType.OTHER);
    expect(productTypeFromCode('')).toBe(ProductType.OTHER);
    expect(productTypeFromCode('STAND_42')).toBe(ProductType.OTHER);
  });
});
