import type { ProductType } from '@prisma/client';

/**
 * Repli visuel générique quand un produit MEDIA n'a pas d'image réelle (pas de
 * correspondance dans `image_map.csv` / pas d'`imageId`). Les fichiers sources
 * viennent d'un lot de visuels génériques fournis par le métier (ni liés à un
 * salon ni à un produit Klipso précis), stockés dans `data/input/images/defaults`
 * et servis comme n'importe quelle image produit (cf. `getItemsImageDir`).
 *
 * Uniquement pour `type === 'MEDIA'` : les produits non-visuels (badge,
 * invitation, sponsoring sur-mesure...) restent sans image plutôt que d'afficher
 * un visuel non pertinent.
 */
const DEFAULT_PRODUCT_IMAGE_DIR = 'defaults';

type DefaultImageRule = {
  storageKey: string;
  matches: (normalizedNameFr: string) => boolean;
};

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function defaultStorageKey(filename: string): string {
  return `${DEFAULT_PRODUCT_IMAGE_DIR}/${filename}`;
}

const RULES: DefaultImageRule[] = [
  {
    storageKey: defaultStorageKey('emailing-banner.jpg'),
    matches: (n) => /newsletter|emailing/.test(n),
  },
  {
    storageKey: defaultStorageKey('ticketing-banner.jpg'),
    matches: (n) => /billetterie|billet/.test(n),
  },
  {
    storageKey: defaultStorageKey('preregistration-banner.jpg'),
    matches: (n) => /pre.?enregistrement/.test(n),
  },
  {
    storageKey: defaultStorageKey('calendar-banner.jpg'),
    matches: (n) => /calendrier|agenda/.test(n),
  },
  {
    storageKey: defaultStorageKey('mobile-app.jpg'),
    matches: (n) => /application mobile/.test(n),
  },
  {
    storageKey: defaultStorageKey('whitepaper.jpg'),
    matches: (n) => /livre blanc/.test(n),
  },
  {
    storageKey: defaultStorageKey('exhibitor-sheet-logo.jpg'),
    matches: (n) => /liste des exposants|raison sociale/.test(n),
  },
  {
    storageKey: defaultStorageKey('interactive-plan-logo.jpg'),
    matches: (n) => /logo/.test(n) && /plan de visite|plan interactif/.test(n),
  },
  {
    storageKey: defaultStorageKey('route-logo.jpg'),
    matches: (n) => /logo/.test(n) && /parcours|orientation/.test(n),
  },
  {
    storageKey: defaultStorageKey('logo.jpg'),
    matches: (n) => /logo/.test(n),
  },
  {
    storageKey: defaultStorageKey('interactive-plan-banner.jpg'),
    matches: (n) => /plan de visite|plan interactif/.test(n),
  },
];

const CATCH_ALL_STORAGE_KEY = defaultStorageKey('banner.jpg');

/**
 * Clé de stockage de l'image générique correspondant à ce produit, ou `null`
 * si le produit n'est pas de type `MEDIA` (voir doc du module).
 */
export function resolveDefaultProductImageStorageKey(product: {
  nameFr: string;
  type: ProductType;
}): string | null {
  if (product.type !== 'MEDIA') {
    return null;
  }
  const normalizedName = normalize(product.nameFr);
  const rule = RULES.find((r) => r.matches(normalizedName));
  return rule?.storageKey ?? CATCH_ALL_STORAGE_KEY;
}
