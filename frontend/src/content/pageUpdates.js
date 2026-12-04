/**
 * AXE-1140 : date « Mis à jour le … » des pages éditoriales, côté React.
 * La source de vérité est le <time datetime> de public/<page>.html (lu au build pour le sitemap) ;
 * tests/unit/pageUpdates.test.js vérifie que ces dates restent identiques.
 */
export const PAGE_UPDATED = {
  ats: '2026-11-30',
  'score-ats': '2026-11-30',
  faq: '2026-11-30',
  'modeles-cv': '2026-11-30',
  'guide-cv': '2026-11-30',
  'erreurs-cv': '2026-11-30',
  'cv-par-metier': '2026-11-30',
  'cv-adapte-chaque-offre': '2026-11-30',
  'ats-en-france': '2026-11-30',
  'lettre-de-motivation': '2026-11-30',
  'cv-reconversion-sans-experience': '2026-11-30',
  'a-propos': '2026-11-30',
};

/**
 * AXE-1144 : date de première mise en ligne de chaque guide (datePublished du JSON-LD),
 * relevée dans l'historique git (premier commit qui crée la page). La FAQ n'a pas d'Article.
 */
export const PAGE_PUBLISHED = {
  ats: '2026-03-13',
  'score-ats': '2026-11-30',
  'modeles-cv': '2026-03-13',
  'guide-cv': '2026-03-13',
  'erreurs-cv': '2026-03-13',
  'cv-par-metier': '2026-03-13',
  'cv-adapte-chaque-offre': '2026-03-14',
  'ats-en-france': '2026-11-30',
  'lettre-de-motivation': '2026-11-30',
  'cv-reconversion-sans-experience': '2026-11-30',
};

/** '2026-11-16' -> '16 novembre 2026' */
export function formatUpdated(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
