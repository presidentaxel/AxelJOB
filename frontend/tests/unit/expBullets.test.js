/**
 * AXE-1656 : plafond de 5 points par expérience, expliqué dans le Profil.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAX_BULLETS_PER_EXPERIENCE } from '../../src/constants.js';
import {
  bulletCountLabel,
  bulletHiddenFlags,
  bulletLimitHint,
  filledBulletCount,
  mergeBulletIntoPrevious,
} from '../../src/lib/expBullets.js';

test('le plafond front vaut celui du back', () => {
  const py = readFileSync(new URL('../../../backend/config.py', import.meta.url), 'utf8');
  const back = Number(py.match(/^MAX_BULLETS_PER_EXPERIENCE = (\d+)$/m)?.[1]);
  assert.equal(MAX_BULLETS_PER_EXPERIENCE, 5);
  assert.equal(back, MAX_BULLETS_PER_EXPERIENCE);
});

test('compteur : « n / 5 points », puis ce qui va dans le CV', () => {
  assert.equal(bulletCountLabel(3), '3 / 5 points');
  assert.equal(bulletCountLabel(5), '5 / 5 points');
  assert.equal(bulletCountLabel(7), '7 points, 5 dans le CV de base');
});

test('les points vides ne comptent pas', () => {
  assert.equal(filledBulletCount(['a', '', '  ', 'b']), 2);
  assert.equal(filledBulletCount(undefined), 0);
});

test('pas affiché : seulement les points remplis au-delà des 5 premiers remplis', () => {
  const list = ['a', '', 'b', 'c', 'd', 'e', ' ', 'f', 'g'];
  assert.deepEqual(
    list.map((b, j) => (bulletHiddenFlags(list)[j] ? b : null)).filter(Boolean),
    ['f', 'g'],
  );
  assert.equal(bulletHiddenFlags(list)[6], false); // un point vide reste éditable, sans marque
});

test('explication à partir de 5 points ; au-delà, l’adaptation peut se servir des points en trop', () => {
  assert.equal(bulletLimitHint(4), null);
  assert.equal(
    bulletLimitHint(5),
    "5 points maximum : un recruteur lit vite. Si la page déborde, l'adaptation garde les plus utiles pour l'offre.",
  );
  assert.equal(
    bulletLimitHint(6),
    "5 points maximum : un recruteur lit vite. Au-delà, ces points ne sont pas dans ton CV de base, mais l'adaptation peut s'en servir pour une offre. Si la page déborde, elle garde les plus utiles.",
  );
});

test('fusion : le texte rejoint le point précédent, le point disparaît', () => {
  assert.deepEqual(mergeBulletIntoPrevious(['a', 'b', 'c'], 2), ['a', 'b ; c']);
  assert.deepEqual(mergeBulletIntoPrevious(['a', 'Fin.', ' Suite '], 2), ['a', 'Fin. Suite']);
  assert.deepEqual(mergeBulletIntoPrevious(['a', '', 'c'], 2), ['a', 'c']);
  assert.deepEqual(mergeBulletIntoPrevious(['a', 'b'], 0), ['a', 'b']);
});

test('Profil : bouton désactivé au plafond, points en trop marqués et fusionnables, annulation', () => {
  const src = readFileSync(new URL('../../src/components/ProfileView.jsx', import.meta.url), 'utf8');
  assert.match(src, /disabled=\{Boolean\(limitHint\)\}/);
  assert.match(src, /Pas affiché dans le CV de base/);
  assert.match(src, /if \(filledBulletCount\(bullets\) >= MAX_BULLETS_PER_EXPERIENCE\) return prev;/);
  assert.match(src, /aria-label=\{`Fusionner le point \$\{j \+ 1\} avec le point \$\{j\}`\}/);
  assert.match(src, /Fusionné\s*<Button variant="link" size="sm" onClick=\{undoMerge\}>Annuler<\/Button>/);
});

test('l’édition du CV adapté ne recoupe plus à 3 points', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /bullet_points[^\n]*slice\(0, 3\)/);
});
