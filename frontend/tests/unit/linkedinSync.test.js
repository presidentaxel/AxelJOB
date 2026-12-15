import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isLinkedInSyncRefusal,
  isLinkedInSyncReturn,
  LINKEDIN_PENDING_MAX_AGE_MS,
  LINKEDIN_SYNC_KEY,
} from '../../src/lib/linkedinSync.js';

function storageWith(value) {
  const data = new Map(value === undefined ? [] : [[LINKEDIN_SYNC_KEY, value]]);
  return {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => data.delete(key),
  };
}

test('retour LinkedIn : intention récente', () => {
  const url = 'https://x.test/login?next=/app/profil&code=abc';
  assert.equal(isLinkedInSyncReturn({ storage: storageWith('1000'), url, now: 2000 }), true);
});

test('retour arrière depuis LinkedIn : l’écran Bienvenue reste', () => {
  const url = 'https://x.test/app/bienvenue';
  assert.equal(isLinkedInSyncReturn({ storage: storageWith('1000'), url, now: 2000 }), false);
});

test('sans intention, on ne détourne pas l’écran Bienvenue', () => {
  assert.equal(isLinkedInSyncReturn({ storage: storageWith(undefined) }), false);
});

test('un refus ou une intention périmée sont effacés', () => {
  for (const opts of [
    { url: 'https://x.test/login?next=/app/profil&error=access_denied', now: 2000 },
    { url: 'https://x.test/login#error_description=refus', now: 2000 },
    { now: 1000 + LINKEDIN_PENDING_MAX_AGE_MS + 1 },
  ]) {
    const storage = storageWith('1000');
    assert.equal(isLinkedInSyncReturn({ storage, ...opts }), false);
    assert.equal(storage.getItem(LINKEDIN_SYNC_KEY), null);
  }
});

test('refus chez LinkedIn : reconnu une fois, seulement pour notre redirection', () => {
  const url = 'https://x.test/login?next=/app/profil#error=access_denied';
  const storage = storageWith('1000');
  assert.equal(isLinkedInSyncRefusal({ storage, url, now: 2000 }), true);
  assert.equal(isLinkedInSyncRefusal({ storage, url, now: 2000 }), false);
  const other = 'https://x.test/login#error=access_denied';
  assert.equal(isLinkedInSyncRefusal({ storage: storageWith('1000'), url: other, now: 2000 }), false);
});
