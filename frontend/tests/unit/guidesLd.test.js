/**
 * AXE-1144 : JSON-LD des pages éditoriales généré par scripts/sync-guides-ld.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ORG_ID, PAGES, WEBSITE_ID, syncPage } from '../../scripts/sync-guides-ld.mjs';
import { PAGE_PUBLISHED, PAGE_UPDATED } from '../../src/content/pageUpdates.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const graphs = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const nodes = (html) => graphs(html).flatMap((g) => g['@graph'] || [g]);

test('le JSON-LD des pages éditoriales est à jour (npm run guides-ld:sync)', () => {
  for (const page of PAGES) {
    const src = read(`public/${page}.html`);
    assert.equal(syncPage(page, src), src, `${page}.html périmé`);
  }
});

test('Article (auteur = Organization de l’accueil, dates de pageUpdates.js) et BreadcrumbList sur chaque guide', () => {
  const home = nodes(read('index.html'));
  assert.ok(home.some((n) => n['@id'] === ORG_ID && n['@type'] === 'Organization'), 'Organization de l’accueil');
  assert.ok(home.some((n) => n['@id'] === WEBSITE_ID && n['@type'] === 'WebSite'), 'WebSite de l’accueil');
  for (const page of PAGES) {
    const all = nodes(read(`public/${page}.html`));
    const crumb = all.find((n) => n['@type'] === 'BreadcrumbList');
    assert.equal(crumb.itemListElement.at(-1).item, `https://job.axelproject.fr/${page}`, page);
    const article = all.find((n) => n['@type'] === 'Article');
    if (page === 'faq') {
      assert.equal(article, undefined);
      assert.ok(all.some((n) => n['@type'] === 'FAQPage'), 'FAQPage conservé');
      continue;
    }
    assert.deepEqual(article.author, { '@id': ORG_ID }, page);
    assert.deepEqual(article.publisher, { '@id': ORG_ID }, page);
    assert.equal(article.datePublished, PAGE_PUBLISHED[page], page);
    assert.equal(article.dateModified, PAGE_UPDATED[page], page);
    assert.ok(article.headline && article.image && article.description, page);
    assert.ok(all.some((n) => n['@id'] === ORG_ID && n.name), `${page}: Organization nommée`);
  }
  const list = nodes(read('public/erreurs-cv.html')).find((n) => n['@type'] === 'ItemList');
  assert.equal(list.itemListElement.length, 7);
});
