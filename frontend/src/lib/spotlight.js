/**
 * Zone à mettre en avant (tutoriel, aide Support) : premier élément visible du sélecteur,
 * agrandi d'une marge, avec un arrondi qui suit celui de l'élément.
 */
export function measureSpotlight(selector, pad = 6) {
  if (!selector || typeof document === 'undefined') return null;
  // Un même sélecteur peut viser une version cachée (ex. barre du haut sur téléphone) : on prend la visible.
  // shortcut: découpe naïve sur les virgules, pas de :is(a, b) dans les sélecteurs passés ici.
  // Sélecteurs essayés dans l'ordre ; une zone vide (ex. liste sans élément) ne compte pas.
  const usable = (node) => node.getClientRects().length > 0 && node.getBoundingClientRect().height > 8;
  let el = null;
  for (const part of selector.split(',')) {
    el = Array.from(document.querySelectorAll(part.trim())).find(usable);
    if (el) break;
  }
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return {
    el,
    top: rect.top - pad,
    left: rect.left - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
    radius: radius ? radius + pad : null,
    elRect: rect,
  };
}

/** Même zone qu'avant (au pixel près) : évite des rendus inutiles pendant le suivi. */
export function sameSpotlight(a, b) {
  if (!a || !b) return a === b;
  return ['top', 'left', 'width', 'height', 'radius'].every((k) => Math.round(a[k] || 0) === Math.round(b[k] || 0));
}
