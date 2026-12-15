/**
 * AXE-1656 : plafond de 5 points par expérience, expliqué dans le Profil.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAX_BULLETS_PER_EXPERIENCE } from '../../src/constants.js';
import { bulletCountLabel, bulletLimitHint } from '../../src/lib/expBullets.js';

test('le plafond front vaut celui du back', () => {
  const py = readFileSync(new URL('../../../backend/config.py', import.meta.url), 'utf8');
  const back = Number(py.match(/^MAX_BULLETS_PER_EXPERIENCE = (\d+)$/m)?.[1]);
  assert.equal(MAX_BULLETS_PER_EXPERIENCE, 5);
  assert.equal(back, MAX_BULLETS_PER_EXPERIENCE);
});

test('compteur : « n / 5 points », puis ce qui va dans le CV', () => {
  assert.equal(bulletCountLabel(3), '3 / 5 points');
  assert.equal(bulletCountLabel(5), '5 / 5 points');
  assert.equal(bulletCountLabel(7), '7 points, 5 dans le CV');
});

test('explication seulement à partir de 5 points', () => {
  assert.equal(bulletLimitHint(4), null);
  assert.match(bulletLimitHint(5), /^5 points maximum : un recruteur lit vite\./);
  assert.doesNotMatch(bulletLimitHint(5), /Remonte/);
  assert.match(bulletLimitHint(6), /Remonte ceux à garder, ou fusionne-les\.$/);
});

test('Profil : bouton désactivé au plafond et points en trop marqués, rien supprimé', () => {
  const src = readFileSync(new URL('../../src/components/ProfileView.jsx', import.meta.url), 'utf8');
  assert.match(src, /disabled=\{Boolean\(limitHint\)\}/);
  assert.match(src, /Pas affiché dans le CV/);
  assert.match(src, /if \(bullets\.length >= MAX_BULLETS_PER_EXPERIENCE\) return prev;/);
});

test('l’édition du CV adapté ne recoupe plus à 3 points', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /bullet_points[^\n]*slice\(0, 3\)/);
});
