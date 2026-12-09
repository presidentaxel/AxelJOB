/**
 * AXE-1140 : remplit le <lastmod> de dist/sitemap.xml au build (après vite build).
 * Source de vérité : la date dans le HTML de chaque page, pas git (le build Docker n'a pas .git).
 * - pages de contenu : <time datetime="AAAA-MM-JJ"> (« Mis à jour le … ») ;
 * - accueil (index.html) : "dateModified" du JSON-LD.
 * Une URL du sitemap sans date fait échouer le build.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://job.axelproject.fr/';
const DATE_RE = /<time\b[^>]*\bdatetime="(\d{4}-\d{2}-\d{2})"|"dateModified":\s*"(\d{4}-\d{2}-\d{2})"/;

export function pageDate(html) {
  const m = html.match(DATE_RE);
  return m ? m[1] || m[2] : null;
}

/** '/' -> index.html, '/faq' -> faq.html */
export function htmlFileFor(loc) {
  const rest = loc.startsWith(ORIGIN) ? loc.slice(ORIGIN.length) : null;
  if (rest === null) throw new Error(`URL hors site dans le sitemap : ${loc}`);
  return rest === '' ? 'index.html' : `${rest}.html`;
}

/** Remplace ou insère le <lastmod> de chaque <url>. readHtml(fichier) renvoie le HTML de la page. */
export function applyLastmod(xml, readHtml) {
  return xml.replace(/(\r?\n?)([ \t]*)<loc>([^<]+)<\/loc>(?:\s*<lastmod>[^<]*<\/lastmod>)?/g, (_, nl, indent, loc) => {
    const file = htmlFileFor(loc);
    const date = pageDate(readHtml(file));
    if (!date) throw new Error(`Aucune date de mise à jour dans ${file} (pour ${loc})`);
    const eol = nl || '\n';
    return `${nl}${indent}<loc>${loc}</loc>${eol}${indent}<lastmod>${date}</lastmod>`;
  });
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  const sitemap = path.join(dist, 'sitemap.xml');
  const out = applyLastmod(readFileSync(sitemap, 'utf8'), (f) => readFileSync(path.join(dist, f), 'utf8'));
  writeFileSync(sitemap, out);
  console.log('Écrit: dist/sitemap.xml (lastmod)');
}
