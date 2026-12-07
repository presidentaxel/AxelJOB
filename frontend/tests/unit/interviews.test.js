import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getLastInterviewStage } from '../../src/lib/interviews.js';

test('getLastInterviewStage : entretien le plus récent par date', () => {
  assert.equal(
    getLastInterviewStage([
      { etape: 'Round 2', date: '2026-12-05' },
      { etape: 'RH', date: '2026-11-20' },
    ]),
    'Round 2',
  );
});

test('getLastInterviewStage : sans date, le dernier enregistré', () => {
  assert.equal(getLastInterviewStage([{ etape: 'RH' }, { etape: 'Round 1' }]), 'Round 1');
  assert.equal(getLastInterviewStage([{ etape: 'Final', date: '2026-12-01' }, { etape: 'Autre' }]), 'Final');
});

test('getLastInterviewStage : vide', () => {
  assert.equal(getLastInterviewStage(null), '');
  assert.equal(getLastInterviewStage([{ mode: 'Visio' }]), '');
});
