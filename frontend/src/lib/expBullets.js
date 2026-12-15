import { MAX_BULLETS_PER_EXPERIENCE as MAX } from '../constants.js';

/** Compteur des points d'une expérience dans le Profil (AXE-1656). */
export function bulletCountLabel(count) {
  return count > MAX ? `${count} points, ${MAX} dans le CV` : `${count} / ${MAX} points`;
}

/** Phrase sous la liste quand le plafond est atteint ou dépassé, sinon null. */
export function bulletLimitHint(count) {
  if (count < MAX) return null;
  const why = `${MAX} points maximum : un recruteur lit vite. Si la page déborde, l'adaptation garde les plus utiles pour l'offre.`;
  return count > MAX ? `${why} Remonte ceux à garder, ou fusionne-les.` : why;
}
