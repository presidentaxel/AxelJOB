import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  RELANCE_DAYS,
  parseApplicationDate,
  isApplicationToFollowUp,
  computeApplicationMetrics,
  getApplicationCardAccent,
  getSansSuiteBadge,
  getRefusRaisonOptions,
  REFUS_RAISON_TYPES,
  DESISTEMENT_RAISON,
  getGoalPeriodStart,
  countSentInGoalPeriod,
} from '../../src/lib/applicationStats.js';

test('parseApplicationDate est réexporté depuis applicationStats', () => {
  assert.ok(parseApplicationDate('2026-01-10') instanceof Date);
});

test('getApplicationCardAccent : offre / refus / relancer', () => {
  const now = new Date('2026-08-21T12:00:00Z');
  assert.equal(getApplicationCardAccent({ statut: 'offre', date: '2026-08-20' }, { now }), 'offre');
  assert.equal(getApplicationCardAccent({ statut: 'refus', date: '2026-08-20' }, { now }), 'refus');
  assert.equal(
    getApplicationCardAccent({ statut: 'candidature_envoyee', date: '2026-08-01' }, { now }),
    'relancer',
  );
  assert.equal(
    getApplicationCardAccent({ statut: 'candidature_envoyee', date: '2026-08-20' }, { now }),
    null,
  );
});

test('isApplicationToFollowUp : 14j+ en attente', () => {
  const now = new Date('2026-08-21T12:00:00Z');
  assert.equal(
    isApplicationToFollowUp(
      { statut: 'candidature_envoyee', date: '2026-08-01', archived: false },
      { now },
    ),
    true,
  );
  assert.equal(
    isApplicationToFollowUp(
      { statut: 'candidature_envoyee', date: '2026-08-20', archived: false },
      { now },
    ),
    false,
  );
  assert.equal(
    isApplicationToFollowUp(
      { statut: 'interview', date: '2026-07-01', archived: false },
      { now },
    ),
    false,
  );
  assert.equal(
    isApplicationToFollowUp(
      { statut: 'candidature_envoyee', date: '2026-07-01', archived: true },
      { now },
    ),
    false,
  );
});

test('computeApplicationMetrics : total, relance, taux, délai', () => {
  const now = new Date('2026-08-21T12:00:00Z');
  const metrics = computeApplicationMetrics(
    [
      { statut: 'candidature_envoyee', date: '2026-08-01', archived: false },
      { statut: 'a_postuler', date: '2026-07-01', archived: false },
      {
        statut: 'reponse_recue',
        date_envoi: '2026-08-01',
        date_reponse: '2026-08-11',
        archived: false,
      },
      {
        statut: 'refus',
        date_envoi: '2026-08-01',
        date_reponse: '2026-08-05',
        archived: false,
      },
      { statut: 'offre', date: '2026-08-10', archived: true },
    ],
    { now },
  );

  assert.equal(metrics.total, 4);
  assert.equal(metrics.toFollowUp, 2);
  assert.equal(metrics.sent, 3);
  assert.equal(metrics.responded, 2);
  assert.equal(metrics.responseRatePct, 67);
  assert.equal(metrics.avgResponseDays, 7);
  assert.equal(RELANCE_DAYS, 14);
});

test('computeApplicationMetrics : sans envoi → taux et délai null', () => {
  const metrics = computeApplicationMetrics([
    { statut: 'a_postuler', date: '2026-08-01', archived: false },
  ]);
  assert.equal(metrics.total, 1);
  assert.equal(metrics.responseRatePct, null);
  assert.equal(metrics.avgResponseDays, null);
});

test('getSansSuiteBadge : désistement, refus direct, refus après entretiens', () => {
  assert.equal(getSansSuiteBadge({ statut: 'interview' }), null);
  assert.deepEqual(getSansSuiteBadge({ statut: 'refus', refus_raison_type: DESISTEMENT_RAISON, interviews: [{}] }), {
    kind: 'desistement',
    label: 'Désistement',
  });
  assert.equal(getSansSuiteBadge({ statut: 'refus' }).label, 'Refus direct');
  assert.equal(getSansSuiteBadge({ statut: 'refus', interviews: [{ etape: 'RH' }] }).label, 'Refus après 1 entretien');
  assert.equal(getSansSuiteBadge({ statut: 'refus', interviews: [{}, {}] }).label, 'Refus après 2 entretiens');
  assert.equal(getApplicationCardAccent({ statut: 'refus', refus_raison_type: DESISTEMENT_RAISON }), null);
});

test('computeApplicationMetrics : taux de refus et de désistement, désistement hors taux de réponse et délai', () => {
  const metrics = computeApplicationMetrics([
    { statut: 'candidature_envoyee', date_envoi: '2026-08-01' },
    { statut: 'refus', date_envoi: '2026-08-01', date_reponse: '2026-08-03' },
    { statut: 'interview', date_envoi: '2026-08-01', date_reponse: '2026-08-05' },
    { statut: 'refus', refus_raison_type: DESISTEMENT_RAISON, date_envoi: '2026-08-01', date_reponse: '2026-08-31' },
  ], { now: new Date('2026-08-21T12:00:00Z') });
  assert.equal(metrics.sent, 4);
  assert.equal(metrics.desisted, 1);
  assert.equal(metrics.responseRatePct, 67);
  assert.equal(metrics.refusalRatePct, 33);
  assert.equal(metrics.desistementRatePct, 25);
  assert.equal(metrics.avgResponseDays, 3);
});

test('getGoalPeriodStart : jour, semaine (lundi), mois', () => {
  const sunday = new Date(2026, 11, 6, 15, 0);
  assert.deepEqual(getGoalPeriodStart('day', sunday), new Date(2026, 11, 6));
  assert.deepEqual(getGoalPeriodStart('week', sunday), new Date(2026, 10, 30));
  assert.deepEqual(getGoalPeriodStart('week', new Date(2026, 10, 30, 9, 0)), new Date(2026, 10, 30));
  assert.deepEqual(getGoalPeriodStart('month', sunday), new Date(2026, 11, 1));
});

test('countSentInGoalPeriod : date d’envoi, archivées comprises, hors À postuler', () => {
  const now = new Date(2026, 11, 3, 15, 0);
  const apps = [
    { statut: 'candidature_envoyee', date_envoi: '2026-12-03' },
    { statut: 'refus', date_envoi: '2026-12-01', archived: true },
    { statut: 'candidature_envoyee', date_envoi: '2026-11-29' },
    { statut: 'a_postuler', date: '2026-12-02' },
  ];
  assert.equal(countSentInGoalPeriod(apps, 'day', { now }), 1);
  assert.equal(countSentInGoalPeriod(apps, 'week', { now }), 2);
  assert.equal(countSentInGoalPeriod(apps, 'month', { now }), 2);
});

test('computeApplicationMetrics : envoyées aujourd’hui et moyenne par jour sur 7 jours', () => {
  const now = new Date(2026, 7, 21, 15, 0);
  const metrics = computeApplicationMetrics(
    [
      { statut: 'candidature_envoyee', date_envoi: '2026-08-21', archived: false },
      { statut: 'interview', date_envoi: '2026-08-21', archived: false },
      { statut: 'refus', date: '2026-08-15', archived: false },
      { statut: 'candidature_envoyee', date_envoi: '2026-08-14', archived: false },
      { statut: 'a_postuler', date: '2026-08-21', archived: false },
      { statut: 'candidature_envoyee', date_envoi: '2026-08-21', archived: true },
    ],
    { now },
  );
  assert.equal(metrics.sentToday, 2);
  // 3 envoyées du 15 au 21 inclus (le 14 est hors fenêtre) → 3 / 7 ≈ 0,4
  assert.equal(metrics.sentPerDayLast7Days, 0.4);
});

test('getRefusRaisonOptions : raisons par défaut puis raisons saisies, sans doublon', () => {
  const options = getRefusRaisonOptions([
    { refus_raison_type: 'Salaire trop bas' },
    { refus_raison_type: 'poste pourvu' },
    { refus_raison_type: ' Salaire trop bas ' },
    { refus_raison_type: '' },
    {},
  ]);
  assert.deepEqual(options, [...REFUS_RAISON_TYPES, 'Salaire trop bas']);
  assert.deepEqual(getRefusRaisonOptions(null), REFUS_RAISON_TYPES);
});
