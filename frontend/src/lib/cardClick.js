/**
 * Clic « sur le fond » d'une carte : pas sur un bouton, lien ou champ de la carte,
 * ni dans une feuille ouverte en portail (l'événement React remonte quand même jusqu'à la carte).
 */
export function isCardBackgroundClick(event) {
  const { target, currentTarget } = event;
  if (!currentTarget?.contains?.(target)) return false;
  return !target.closest?.('button, a, input, select, textarea, label, [role="dialog"]');
}
