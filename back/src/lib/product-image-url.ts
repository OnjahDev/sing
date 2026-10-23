/**
 * Chemin URL servi par {@link ServeStaticModule} (`/static/product-images`).
 */
export const PRODUCT_IMAGES_SERVE_PATH = '/static/product-images';

export function productImageUrlFromStorageKey(storageKey: string): string {
  const encoded = storageKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${PRODUCT_IMAGES_SERVE_PATH}/${encoded}`;
}
