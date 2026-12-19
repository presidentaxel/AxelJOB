import { useEffect } from 'react';

// Une seule source par texte juridique : les pages statiques public/cgu.html,
// public/confidentialite.html et public/mentions-legales.html (AXE-1636, AXE-1556).
// Ces URL sont dans STATIC_PAGES (entry-conditional.js) : le rechargement sert la page
// statique sans relancer l'app, donc pas de boucle.
const PAGES = new Set(['cgu', 'confidentialite', 'mentions-legales']);

export default function LegalPages({ page }) {
  useEffect(() => {
    if (PAGES.has(page)) window.location.replace(`/${page}`);
  }, [page]);
  return null;
}
