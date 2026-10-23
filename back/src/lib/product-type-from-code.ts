import { ProductType } from '@prisma/client';

const PREFIX_MAP: { prefix: string; type: ProductType }[] = [
  { prefix: 'PRODSPEC_', type: ProductType.SERVICE },
  { prefix: 'PUBSIGNAL_', type: ProductType.MEDIA },
  { prefix: 'PUBEDIT_', type: ProductType.MEDIA },
  { prefix: 'PUBWEB_', type: ProductType.MEDIA },
  { prefix: 'PUBOBJ_', type: ProductType.SERVICE },
  { prefix: 'WEBEDIT_', type: ProductType.MEDIA },
  { prefix: 'REM', type: ProductType.OTHER },
];

export function productTypeFromCode(code: string): ProductType {
  for (const { prefix, type } of PREFIX_MAP) {
    if (code.startsWith(prefix)) return type;
  }
  return ProductType.OTHER;
}
