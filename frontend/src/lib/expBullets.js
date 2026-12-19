import { MAX_BULLETS_PER_EXPERIENCE as MAX } from '../constants.js';

const filled = (b) => typeof b === 'string' && b.trim() !== '';

/** Nombre de points remplis : les points vides ne vont pas dans le CV et ne comptent pas (AXE-1656). */
export function filledBulletCount(bullets) {
  return (bullets || []).filter(filled).length;
}

/** Pour chaque point : true s'il est rempli mais au-delà des MAX premiers remplis (pas dans le CV de base). */
export function bulletHiddenFlags(bullets) {
  let rank = 0;
  return (bullets || []).map((b) => filled(b) && rank++ >= MAX);
}

/** Compteur des points d'une expérience dans le Profil. */
export function bulletCountLabel(count) {
  return count > MAX ? `${count} points, ${MAX} dans le CV de base` : `${count} / ${MAX} points`;
}

/** Phrase sous la liste quand le plafond est atteint ou dépassé, sinon null. */
export function bulletLimitHint(count) {
  if (count < MAX) return null;
  const head = `${MAX} points maximum : un recruteur lit vite.`;
  return count > MAX
    ? `${head} Au-delà, ces points ne sont pas dans ton CV de base, mais l'adaptation peut s'en servir pour une offre. Si la page déborde, elle garde les plus utiles.`
    : `${head} Si la page déborde, l'adaptation garde les plus utiles pour l'offre.`;
}

/** Ajoute le point `index` à la fin du précédent, puis le retire de la liste. */
export function mergeBulletIntoPrevious(bullets, index) {
  if (index < 1 || index >= bullets.length) return bullets;
  const prev = (bullets[index - 1] || '').trimEnd();
  const cur = (bullets[index] || '').trim();
  const sep = !prev || !cur ? '' : /[.;:!?]$/.test(prev) ? ' ' : ' ; ';
  const next = bullets.slice();
  next[index - 1] = prev + sep + cur;
  next.splice(index, 1);
  return next;
}
