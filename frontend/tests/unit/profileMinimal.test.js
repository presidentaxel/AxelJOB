import assert from 'node:assert/strict';
import test from 'node:test';
import { hasExperienceOrFormation } from '../../src/lib/profileMinimal.js';

test('profil vide ou absent : pas rempli', () => {
  assert.equal(hasExperienceOrFormation(null), false);
  assert.equal(hasExperienceOrFormation({}), false);
  assert.equal(hasExperienceOrFormation({ prenom: 'Léa', experiences: [{ poste: '  ' }], formations: [{ diplome: '' }] }), false);
});

test('une expérience ou une formation suffit', () => {
  assert.equal(hasExperienceOrFormation({ experiences: [{ poste: 'Vendeuse' }] }), true);
  assert.equal(hasExperienceOrFormation({ formations: [{ diplome: 'BTS MCO' }] }), true);
});
