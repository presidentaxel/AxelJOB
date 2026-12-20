import test from 'node:test';
import assert from 'node:assert/strict';
import { profileTooEmptyToAdapt } from '../../src/lib/profileAdaptReady.js';

test('profil vide ou sans poste ni diplôme : adaptation bloquée', () => {
  assert.equal(profileTooEmptyToAdapt({}), true);
  assert.equal(profileTooEmptyToAdapt({ prenom: 'Léa', experiences: [{ poste: '  ' }], formations: [{ diplome: '' }] }), true);
});

test('une expérience ou une formation suffit', () => {
  assert.equal(profileTooEmptyToAdapt({ experiences: [{ poste: 'Vendeuse' }] }), false);
  assert.equal(profileTooEmptyToAdapt({ formations: [{ diplome: 'BTS MCO' }] }), false);
});

test('profil pas encore chargé : on ne bloque pas', () => {
  assert.equal(profileTooEmptyToAdapt(null), false);
});
