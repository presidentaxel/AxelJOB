/**
 * AXE-1144 : JSON-LD des pages éditoriales (Article + BreadcrumbList, ItemList sur /erreurs-cv,
 * BreadcrumbList seul sur /faq qui garde son FAQPage), écrit dans public/<page>.html
 * entre les marqueurs GUIDE-LD:START / GUIDE-LD:END.
 * Une seule source : titre, description, image, kicker et intertitres viennent du HTML de la page,
 * les dates de src/content/pageUpdates.js. Rien n'est recopié à la main dans 7 blocs.
 *
 * `--check` échoue si une page est périmée (voir tests/unit/guidesLd.test.js).
 * Usage : node scripts/sync-guides-ld.mjs [--check]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PAGE_PUBLISHED, PAGE_UPDATED } from '../src/content/pageUpdates.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://job.axelproject.fr';
/** @id de l'Organization et du WebSite définis dans le graphe de l'accueil (index.html, AXE-1143). */
export const ORG_ID = 'https://axelproject.fr/#organization';
export const WEBSITE_ID = `${SITE}/#website`;
export const PAGES = ['ats', 'score-ats', 'faq', 'modeles-cv', 'guide-cv', 'erreurs-cv', 'cv-par-metier', 'cv-adapte-chaque-offre', 'ats-en-france', 'lettre-de-motivation', 'cv-reconversion-sans-experience'];

const START = '<!-- GUIDE-LD:START (généré par scripts/sync-guides-ld.mjs) -->';
const END = '<!-- GUIDE-LD:END -->';
const MARKED = /^[ \t]*<!-- GUIDE-LD:START[^\n]*-->\n[\s\S]*?<!-- GUIDE-LD:END -->\n/m;

// Retire les balises jusqu'à ce que le texte ne change plus, puis tout chevron restant : ce texte finit dans un <script> JSON-LD (CodeQL js/incomplete-multi-character-sanitization).
const text = (input) => {
  let s = input;
  for (let prev; prev !== s; ) {
    prev = s;
    s = s.replace(/<[^>]*>/g, '');
  }
  return s.replace(/[<>]/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
};
function pick(html, re, what, page) {
  const m = html.match(re);
  if (!m) throw new Error(`${page}.html : ${what} introuvable`);
  return text(m[1]);
}

/** Graphe JSON-LD d'une page, à partir de son HTML. */
export function buildGraph(page, html) {
  const url = `${SITE}/${page}`;
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    '@id': `${url}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: pick(html, /<p class="content-kicker">([^<]+)<\/p>/, 'kicker', page), item: url },
    ],
  };
  if (!PAGE_PUBLISHED[page]) return { '@context': 'https://schema.org', '@graph': [breadcrumb] };

  // Nœud Organization repris de l'accueil (même @id) pour que chaque page se suffise au Rich Results Test.
  const org = {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'AXEL PROJECT',
    url: 'https://axelproject.fr',
    logo: { '@type': 'ImageObject', url: `${SITE}/apple-touch-icon.png`, width: 180, height: 180 },
  };
  const article = {
    '@type': 'Article',
    '@id': `${url}#article`,
    headline: pick(html, /<title>([^<]+?) \| AxeL Job<\/title>/, 'title', page),
    description: pick(html, /<meta name="description" content="([^"]+)"/, 'meta description', page),
    image: pick(html, /<meta property="og:image" content="([^"]+)"/, 'og:image', page),
    datePublished: PAGE_PUBLISHED[page],
    dateModified: PAGE_UPDATED[page],
    inLanguage: 'fr-FR',
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    mainEntityOfPage: url,
  };
  const graph = [article, breadcrumb, org];
  if (page === 'erreurs-cv') {
    const items = [...html.matchAll(/<h3>Erreur n°\d+&nbsp;: ([^<]+)<\/h3>/g)].map((m) => text(m[1]));
    if (items.length !== 7) throw new Error(`erreurs-cv.html : 7 erreurs attendues, ${items.length} trouvées`);
    graph.push({
      '@type': 'ItemList',
      '@id': `${url}#erreurs`,
      name: 'Les 7 erreurs les plus courantes dans un CV',
      numberOfItems: items.length,
      itemListElement: items.map((name, i) => ({ '@type': 'ListItem', position: i + 1, name })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

/** HTML de la page avec le bloc à jour (inséré avant </head> la première fois). */
export function syncPage(page, source) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const html = source.replace(/\r\n/g, '\n');
  const json = JSON.stringify(buildGraph(page, html), null, 2).replace(/\n/g, '\n  ');
  const block = `  ${START}\n  <script type="application/ld+json">\n  ${json}\n  </script>\n  ${END}\n`;
  const out = MARKED.test(html) ? html.replace(MARKED, () => block) : html.replace(/^<\/head>$/m, () => `${block}</head>`);
  if (!out.includes(START)) throw new Error(`${page}.html : </head> introuvable`);
  return out.replace(/\n/g, eol);
}

async function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const page of PAGES) {
    const file = join(ROOT, 'public', `${page}.html`);
    const source = await readFile(file, 'utf8');
    const next = syncPage(page, source);
    if (next !== source) {
      stale.push(file);
      if (!check) await writeFile(file, next);
    }
  }
  if (check && stale.length) {
    console.error(`JSON-LD des guides périmé : lancer \`npm run guides-ld:sync\`.\n${stale.join('\n')}`);
    process.exit(1);
  }
  if (!check) console.log(`JSON-LD des guides synchronisé (${stale.length} fichier(s) modifié(s)).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
