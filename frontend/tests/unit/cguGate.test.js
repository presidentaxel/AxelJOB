/** Écran de nouvel accord aux CGU (AXE-1636). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { formatCguVersion, shouldShowCguGate } from '../../src/lib/cguGate.js';

const late = { version: '2026-03-21', accepted: false, changes: [] };

test('compte à jour ou statut inconnu : pas bloqué', () => {
  assert.equal(shouldShowCguGate({ ...late, accepted: true }, '/app/cv'), false);
  assert.equal(shouldShowCguGate(null, '/app/cv'), false);
});

test('compte en retard : écran sur toute l’app', () => {
  for (const path of ['/app', '/app/cv', '/app/candidatures', '/app/profil']) {
    assert.equal(shouldShowCguGate(late, path), true, path);
  }
});

test('compte en retard : la page Compte reste ouverte (résilier, supprimer)', () => {
  for (const path of ['/app/compte/parametres', '/app/compte/support', '/app/settings']) {
    assert.equal(shouldShowCguGate(late, path), false, path);
  }
});

test('la version s’affiche comme une date', () => {
  assert.equal(formatCguVersion('2026-03-21'), '21 mars 2026');
});

test('une seule source des CGU : LegalPages renvoie vers cgu.html', () => {
  const jsx = readFileSync(new URL('../../src/components/LegalPages.jsx', import.meta.url), 'utf8');
  assert.ok(!/function CGU\b/.test(jsx));
  assert.ok(jsx.includes("window.location.replace('/cgu')"));
});
