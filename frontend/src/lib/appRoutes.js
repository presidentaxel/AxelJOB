/**
 * Chemins workspace authentifié (/app/*).
 * Les sous-routes réelles sont déclarées dans App.jsx (React Router).
 */
export const APP_BASE = '/app';

export const APP_ROUTES = {
  cv: `${APP_BASE}/cv`,
  bienvenue: `${APP_BASE}/bienvenue`,
  candidatures: `${APP_BASE}/candidatures`,
  profil: `${APP_BASE}/profil`,
  linkedin: `${APP_BASE}/linkedin`,
  compte: `${APP_BASE}/compte`,
  compteParametres: `${APP_BASE}/compte/parametres`,
  compteSupport: `${APP_BASE}/compte/support`,
  /** Anciennes URL, redirigées vers un onglet de la page Compte (AXE-1019). */
  settings: `${APP_BASE}/settings`,
  support: `${APP_BASE}/support`,
  monitoring: `${APP_BASE}/monitoring`,
  parcours: `${APP_BASE}/parcours`,
  /** Ancienne URL des candidatures, redirigée vers /app/candidatures (AXE-1567). */
  postule: `${APP_BASE}/postule`,
};

export const APP_DEFAULT_ROUTE = APP_ROUTES.cv;

export function isKnownAppPathname(pathname) {
  if (!pathname) return false;
  if (pathname === APP_BASE || pathname === `${APP_BASE}/`) return true;
  return Object.values(APP_ROUTES).some((route) => pathname.startsWith(route));
}

/**
 * Section logique pour effets (fetch, tracking) - alignée sur l’URL.
 */
export function getViewFromPathname(pathname) {
  if (!pathname) return 'cv';
  if (pathname.startsWith(APP_ROUTES.bienvenue)) return 'bienvenue';
  if (pathname.startsWith(APP_ROUTES.cv)) return 'cv';
  if (pathname.startsWith(APP_ROUTES.candidatures)) return 'candidatures';
  if (pathname.startsWith(APP_ROUTES.postule)) return 'candidatures';
  if (pathname.startsWith(APP_ROUTES.profil)) return 'profil';
  if (pathname.startsWith(APP_ROUTES.linkedin)) return 'profil';
  if (pathname.startsWith(APP_ROUTES.compteSupport)) return 'support';
  if (pathname.startsWith(APP_ROUTES.compte)) return 'settings';
  if (pathname.startsWith(APP_ROUTES.settings)) return 'settings';
  if (pathname.startsWith(APP_ROUTES.support)) return 'support';
  if (pathname.startsWith(APP_ROUTES.monitoring)) return 'monitoring';
  if (pathname.startsWith(APP_ROUTES.parcours)) return 'parcours';
  return 'cv';
}

/** Titre d'onglet de chaque vue /app (AXE-1567), au format des pages publiques « … | AxeL Job ». */
const VIEW_TITLES = {
  bienvenue: 'Bienvenue',
  cv: 'Adapter mon CV',
  candidatures: 'Candidatures',
  profil: 'Profil',
  settings: 'Paramètres',
  support: 'Support',
  monitoring: 'Monitoring',
  parcours: 'Parcours clients',
};

export function appTitleFor(pathname) {
  return `${VIEW_TITLES[getViewFromPathname(pathname)]} | AxeL Job`;
}

/**
 * Anciennes URL → nouvelle adresse : Paramètres / Support et /app/compte nu vers un onglet
 * de la page Compte (AXE-1019), /app/postule vers /app/candidatures (AXE-1567).
 * Renvoie null si aucune redirection n'est nécessaire.
 */
export function accountRedirectFor(pathname) {
  if (!pathname) return null;
  if (pathname.startsWith(APP_ROUTES.postule)) return APP_ROUTES.candidatures + pathname.slice(APP_ROUTES.postule.length);
  if (pathname.startsWith(APP_ROUTES.settings)) return APP_ROUTES.compteParametres;
  if (pathname.startsWith(APP_ROUTES.support)) return APP_ROUTES.compteSupport;
  if (pathname === APP_ROUTES.compte || pathname === `${APP_ROUTES.compte}/`) return APP_ROUTES.compteParametres;
  return null;
}

/**
 * Écrans /app ouverts sur téléphone (epic AXE-1301). Les autres affichent
 * « Cet écran n'est pas encore disponible sur téléphone ». Chaque ticket de l'epic ajoute le sien.
 */
export const MOBILE_READY_APP_ROUTES = [
  APP_ROUTES.candidatures,
  APP_ROUTES.postule,
  APP_ROUTES.cv,
  // AXE-1305 : page Compte (Paramètres, Support) et ses anciennes URL redirigées.
  APP_ROUTES.compte,
  APP_ROUTES.settings,
  APP_ROUTES.support,
  // AXE-1304 : premiers pas, profil et import LinkedIn (/app/linkedin affiche le profil).
  APP_ROUTES.bienvenue,
  APP_ROUTES.profil,
  APP_ROUTES.linkedin,
];

export function isMobileReadyAppPathname(pathname) {
  if (!pathname) return false;
  return MOBILE_READY_APP_ROUTES.some((route) => pathname.startsWith(route));
}
