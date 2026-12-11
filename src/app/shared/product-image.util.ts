export function productImageForCategory(category: string): string {
  const name = (category || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/infusion|\bte\b|chai/.test(name)) return '/images/categories/te.svg';
  if (/zumo|jugo|batido|smoothie|fruta/.test(name)) return '/images/categories/zumos.svg';
  if (/ensalada|salad/.test(name)) return '/images/categories/ensaladas.svg';
  if (/saludable|avena|granola|yogur|healthy|desayuno/.test(name)) return '/images/categories/saludable.svg';
  if (/pizza|empanad/.test(name)) return '/images/categories/pizza.svg';
  if (/sandwich|bocad|tostad|salado|comida|snack/.test(name)) return '/images/categories/bocadillos.svg';
  if (/helado|gelato/.test(name)) return '/images/categories/helados.svg';
  if (/boll|pastel|dulce|postre|repost|tarta|gallet|croissant/.test(name)) return '/images/categories/bolleria.svg';
  if (/cafe|espresso|cafeter/.test(name)) return '/images/categories/cafes.svg';
  if (/bebida|refresco|limonada|fria/.test(name)) return '/images/categories/bebidas.svg';
  return '/images/categories/varios.svg';
}

export function useProductImageFallback(event: Event): void {
  const image = event.target;
  if (image instanceof HTMLImageElement && !image.src.endsWith('/images/categories/varios.svg')) {
    image.src = '/images/categories/varios.svg';
  }
}
