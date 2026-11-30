/**
 * Bloc « Mots-clés ATS » désactivé par défaut : option absente = bloc non rendu,
 * seul un `true` explicite l'active (templates, aperçu, exports PDF/Word).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TEMPLATES_DIR = path.join(FRONTEND_ROOT, '..', 'templates');

test('templates livrés : show_mots_cles_ats vaut false par défaut', async () => {
  const dirs = await readdir(TEMPLATES_DIR, { withFileTypes: true });
  let checked = 0;
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    let meta;
    try {
      meta = JSON.parse(await readFile(path.join(TEMPLATES_DIR, d.name, 'meta.json'), 'utf8'));
    } catch {
      continue;
    }
    const opt = (meta.options || []).find((o) => o?.key === 'show_mots_cles_ats');
    if (!opt) continue;
    assert.equal(opt.default, false, `${d.name}/meta.json`);
    checked += 1;
  }
  assert.ok(checked > 0);
});

test('frontend : une option absente ne réactive plus le bloc mots-clés ATS', async () => {
  for (const rel of ['src/App.jsx', 'src/components/ProfileView.jsx', 'src/components/TemplatePicker.jsx']) {
    const text = await readFile(path.join(FRONTEND_ROOT, rel), 'utf8');
    assert.doesNotMatch(text, /show_mots_cles_ats !== false/, rel);
    assert.doesNotMatch(text, /show_mots_cles_ats(: | = )true/, rel);
  }
  const picker = await readFile(path.join(FRONTEND_ROOT, 'src/components/TemplatePicker.jsx'), 'utf8');
  assert.match(picker, /key: 'show_mots_cles_ats', type: 'boolean', default: false/);
});
