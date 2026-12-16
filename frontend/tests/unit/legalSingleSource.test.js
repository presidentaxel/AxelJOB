/** Une seule source par texte juridique : les pages statiques de public/ (AXE-1636, AXE-1556). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const jsx = read('../../src/components/LegalPages.jsx');
const entry = read('../../src/entry-conditional.js');
const LEGAL = ['cgu', 'confidentialite', 'mentions-legales'];

test('LegalPages ne contient aucun texte juridique, il renvoie vers la page statique', () => {
  assert.doesNotMatch(jsx, /<(h1|h2|h3|p|li|ul|table)\b/, 'aucun balisage de texte');
  assert.doesNotMatch(
    jsx,
    /responsable du traitement|sous-traitant|durée de conservation|hébergé|RGPD|Sentry|Stripe|Supabase|Gemini|SIREN|cookies/i,
    'aucun texte juridique',
  );
  assert.match(jsx, /window\.location\.replace\(`\/\$\{page\}`\)/);
  for (const page of LEGAL) assert.ok(jsx.includes(`'${page}'`), page);
});

test('chaque page légale est servie en statique (pas de boucle de rechargement)', () => {
  for (const page of LEGAL) {
    assert.ok(entry.includes(`'/${page}'`), `/${page} dans STATIC_PAGES`);
    assert.ok(readFileSync(new URL(`../../public/${page}.html`, import.meta.url)).length > 0, page);
  }
});

test('confidentialité et mentions légales affichent leur version en haut de page', () => {
  for (const page of ['confidentialite', 'mentions-legales']) {
    const html = read(`../../public/${page}.html`);
    const main = html.slice(html.indexOf('<main'));
    assert.match(main, /<h1>[^<]+<\/h1>\n\s*<p><em>Version du \d{1,2} \S+ 20\d\d<\/em><\/p>/, page);
  }
});

test('confidentialité : adresse des droits, CNIL, délai, sous-traitants, âge, étude', () => {
  const html = read('../../public/confidentialite.html');
  assert.match(html, /mailto:rgpd@axelproject\.fr/);
  assert.match(html, /cnil\.fr/);
  assert.match(html, /délai d'un mois/);
  assert.match(html, /C'est gratuit/);
  assert.match(html, /18 ans/);
  for (const name of ['Supabase', 'DigitalOcean', 'Cloudflare', 'Gemini', 'Google Analytics', 'Stripe', 'Resend', 'Sentry', 'logo.dev', 'Clearbit', 'LinkedIn']) {
    assert.ok(html.includes(name), name);
  }
  assert.match(html, /Francfort/);
  assert.match(html, /55 jours/);
  assert.match(html, /Étude pour un mémoire/);
  assert.doesNotMatch(html, /questionnaire/i, 'aucun envoi de questionnaire dans le code');
  assert.doesNotMatch(html, /[\u2013\u2014]/, 'pas de tiret cadratin ni demi-cadratin');
});
