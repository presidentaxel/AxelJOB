import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isCardBackgroundClick } from '../../src/lib/cardClick.js';

const card = { contains: (node) => node.inCard };

test('clic sur le texte de la carte : ouvre le détail', () => {
  const target = { inCard: true, closest: () => null };
  assert.equal(isCardBackgroundClick({ target, currentTarget: card }), true);
});

test('clic sur un bouton de la carte : garde son action', () => {
  const target = { inCard: true, closest: () => ({}) };
  assert.equal(isCardBackgroundClick({ target, currentTarget: card }), false);
});

test('clic dans une feuille en portail : ignoré', () => {
  const target = { inCard: false, closest: () => null };
  assert.equal(isCardBackgroundClick({ target, currentTarget: card }), false);
});
