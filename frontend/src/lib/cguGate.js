import { APP_ROUTES } from './appRoutes.js';

/**
 * Écran « Nouvelles CGU » (AXE-1636) : bloque l'app tant que le compte n'a pas accepté
 * la version en vigueur (reçue de GET /api/account/cgu). La page Compte reste ouverte :
 * on doit pouvoir résilier ou supprimer son compte sans accepter.
 */
export function shouldShowCguGate(status, pathname) {
  if (!status || status.accepted !== false) return false;
  const path = pathname || '';
  return !path.startsWith(APP_ROUTES.compte) && !path.startsWith(APP_ROUTES.settings);
}

/** « 2026-03-21 » → « 21 mars 2026 » (la version est la date de mise à jour des CGU). */
export function formatCguVersion(version) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(version || '');
  if (!m) return version || '';
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
