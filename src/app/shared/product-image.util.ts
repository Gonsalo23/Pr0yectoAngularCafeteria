/**
 * Returns a representative image for a menu category. The remote images are
 * served by Unsplash's source endpoint; the local fallback keeps the menu
 * usable when an image cannot be loaded.
 */
export function productImageForCategory(category: string): string {
  const normalized = category.trim().toLocaleLowerCase();
  const photo = normalized.includes('caf') || normalized.includes('beb')
    ? 'photo-1509042239860-f550ce710b93'
    : normalized.includes('post') || normalized.includes('dul')
      ? 'photo-1488477181946-6428a0291777'
      : normalized.includes('boc') || normalized.includes('sal')
        ? 'photo-1553909489-cd47e0ef937f'
        : 'photo-1495474472287-4d71bcdd2085';

  return `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=800&q=80`;
}

export function useProductImageFallback(event: Event): void {
  const image = event.currentTarget;
  if (!(image instanceof HTMLImageElement)) return;

  image.onerror = null;
  image.src = 'assets/images/product-placeholder.svg';
}
