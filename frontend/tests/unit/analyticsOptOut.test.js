import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrCreateAnalyticsSessionId,
  getOrCreateAudienceVisitorId,
  getStoredAttribution,
  isAnalyticsOptedOut,
  setAnalyticsOptOut,
  TRACKER_MAX_AGE_MS,
} from '../../src/analyticsSession.js';

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: (k) => m.delete(String(k)),
  };
}

beforeEach(() => {
  globalThis.localStorage = memoryStorage();
});

test('visiteur audience distinct de la session app et stable', () => {
  const visitor = getOrCreateAudienceVisitorId();
  assert.notEqual(visitor, getOrCreateAnalyticsSessionId());
  assert.equal(getOrCreateAudienceVisitorId(), visitor);
});

test('identifiant recréé après 13 mois et ancien format remplacé', () => {
  const old = Date.now() - TRACKER_MAX_AGE_MS - 1000;
  localStorage.setItem('cv_bot_audience_visitor_v1', JSON.stringify({ id: 'x'.repeat(20), t: old }));
  assert.notEqual(getOrCreateAudienceVisitorId(), 'x'.repeat(20));
  localStorage.setItem('cv_bot_analytics_session_v1', 'legacy-id-sans-date');
  assert.notEqual(getOrCreateAnalyticsSessionId(), 'legacy-id-sans-date');
});

test('attribution de plus de 13 mois ignorée', () => {
  const old = new Date(Date.now() - TRACKER_MAX_AGE_MS - 1000).toISOString();
  localStorage.setItem('cv_bot_first_touch_v1', JSON.stringify({ source: 'x', captured_at: old }));
  assert.equal(getStoredAttribution(), null);
  const now = new Date().toISOString();
  localStorage.setItem('cv_bot_first_touch_v1', JSON.stringify({ source: 'x', captured_at: now }));
  assert.equal(getStoredAttribution().source, 'x');
});

test("l'opposition efface les identifiants et se lève", () => {
  getOrCreateAudienceVisitorId();
  getOrCreateAnalyticsSessionId();
  setAnalyticsOptOut(true);
  assert.equal(isAnalyticsOptedOut(), true);
  assert.equal(localStorage.getItem('cv_bot_audience_visitor_v1'), null);
  assert.equal(localStorage.getItem('cv_bot_analytics_session_v1'), null);
  setAnalyticsOptOut(false);
  assert.equal(isAnalyticsOptedOut(), false);
});
