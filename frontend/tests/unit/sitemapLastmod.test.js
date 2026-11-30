/**
 * AXE-1140 : lastmod du sitemap tiré de la date de chaque page, date visible
 * identique côté HTML statique et React, URL d'accueil sous une seule forme.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyLastmod, pageDate } from '../../scripts/sitemap-lastmod.mjs';
import { PAGE_UPDATED, formatUpdated } from '../../src/content/pageUpdates.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const readPage = (file) => read(file === 'index.html' ? 'index.html' : `public/${file}`);

test('applyLastmod insère ou remplace le lastmod, en gardant les fins de ligne', () => {
  const pages = { 'index.html': '"dateModified": "2026-11-23"', 'faq.html': '<time datetime="2026-11-16">' };
  const xml = '<url>\r\n    <loc>https://job.axelproject.fr/</loc>\r\n    <priority>1.0</priority>\r\n</url>\n<url>\n  <loc>https://job.axelproject.fr/faq</loc>\n  <lastmod>2025-03-21</lastmod>\n</url>';
  assert.equal(
    applyLastmod(xml, (f) => pages[f]),
    '<url>\r\n    <loc>https://job.axelproject.fr/</loc>\r\n    <lastmod>2026-11-23</lastmod>\r\n    <priority>1.0</priority>\r\n</url>\n<url>\n  <loc>https://job.axelproject.fr/faq</loc>\n  <lastmod>2026-11-16</lastmod>\n</url>',
  );
});

test('applyLastmod échoue si une page du sitemap n’a pas de date', () => {
  assert.throws(() => applyLastmod('<loc>https://job.axelproject.fr/ats</loc>', () => '<p>rien</p>'), /ats\.html/);
});

test('chaque URL du sitemap a une date dans sa page', () => {
  const out = applyLastmod(read('public/sitemap.xml'), readPage);
  const locs = out.match(/<loc>/g).length;
  assert.equal(out.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g).length, locs);
});

test('la date « Mis à jour le » est la même en HTML statique et en React', () => {
  for (const [page, iso] of Object.entries(PAGE_UPDATED)) {
    const html = read(`public/${page}.html`);
    assert.equal(pageDate(html), iso, page);
    assert.ok(html.includes(`Mis à jour le <time datetime="${iso}">${formatUpdated(iso)}</time>`), page);
  }
  assert.equal(formatUpdated('2026-11-16'), '16 novembre 2026');
});

test('l’URL d’accueil a toujours le slash final', () => {
  for (const file of ['index.html', 'home.html']) {
    assert.doesNotMatch(readPage(file), /"https:\/\/job\.axelproject\.fr"/, file);
  }
});
