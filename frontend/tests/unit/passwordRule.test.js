import assert from 'node:assert/strict';
import test from 'node:test';
import { passwordRuleError, PASSWORD_MIN_LENGTH } from '../../src/lib/passwordRule.js';

test('passwordRuleError accepte 12 caractères avec les 4 types', () => {
  assert.equal(PASSWORD_MIN_LENGTH, 12);
  assert.equal(passwordRuleError('Abcdefghij1!'), '');
  assert.equal(passwordRuleError('Tr0ub4dour&3xyz'), '');
});

test('passwordRuleError refuse 11 caractères et dit combien il en manque', () => {
  assert.equal(passwordRuleError('Abcdefghi1!'), 'Il manque : 1 caractère de plus.');
  assert.match(passwordRuleError('Ab1!'), /8 caractères de plus/);
});

test('passwordRuleError liste chaque type de caractère manquant', () => {
  assert.equal(passwordRuleError('abcdefghijkl'), 'Il manque : une majuscule, un chiffre, un caractère spécial (ex. ! ? # @).');
  assert.equal(passwordRuleError('ABCDEFGHIJK1!'), 'Il manque : une minuscule.');
  assert.match(passwordRuleError(''), /12 caractères de plus, une majuscule, une minuscule, un chiffre/);
  assert.match(passwordRuleError(undefined), /12 caractères de plus/);
});

test('passwordRuleError suit les classes de Supabase Auth (ASCII)', () => {
  // Accents et espaces ne comptent pas : Supabase les refuserait comme majuscule ou symbole.
  assert.match(passwordRuleError('Ébcdefghijk1!'), /une majuscule/);
  assert.match(passwordRuleError('Abcdefghij1 '), /un caractère spécial/);
  for (const s of ['[', ']', '\\', '-', '`', '~', '"']) {
    assert.equal(passwordRuleError(`Abcdefghij1${s}`), '', s);
  }
});
