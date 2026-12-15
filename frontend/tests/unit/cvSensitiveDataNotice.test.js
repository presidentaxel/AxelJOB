/**
 * AXE-1639 : avertissement données sensibles sous l'import de CV et dans le Profil.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('la phrase cite les données sensibles et l’envoi à l’IA, sans tiret long', () => {
  const src = read('components/CvSensitiveDataNotice.jsx');
  for (const mot of ['santé', 'handicap', 'religion', 'opinions politiques ou syndicales', 'IA']) {
    assert.ok(src.includes(mot), mot);
  }
  assert.doesNotMatch(src, /[–—]/);
});

test('l’avertissement est affiché sous chaque import de CV et dans le Profil', () => {
  for (const path of ['components/OnboardingWizard.jsx', 'components/ProfileView.jsx', 'components/editor/EditorCvImportModal.jsx']) {
    assert.match(read(path), /<CvSensitiveDataNotice \/>/, path);
  }
});

test('le style reste lisible : tokens, 13 px, texte atténué contrasté', () => {
  const css = read('styles/CvSensitiveDataNotice.css');
  assert.match(css, /--ds-font-size-label-sm/);
  assert.match(css, /--ds-color-text-muted/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}/i);
});
