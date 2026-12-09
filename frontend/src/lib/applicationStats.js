/**
 * Métriques actionnables du board Mes candidatures (AXE-378).
 *
 * Définitions (candidatures non archivées) :
 * - total : toutes
 * - à relancer : statut `a_postuler` | `candidature_envoyee` et date d’envoi
 *   (ou `date` liste) ≥ {@link RELANCE_DAYS} jours
 * - taux de réponse : (réponse reçue | entretien | offre | refus)
 *   / (toutes sauf `a_postuler`), en % arrondi
 * - délai moyen : moyenne des (date_reponse − date_envoi) en jours entiers,
 *   uniquement si les deux dates sont présentes (sinon null)
 * - envoyées aujourd'hui / moyenne par jour sur 7 jours (AXE-1320) : date d'envoi
 *   (ou `date` liste) des candidatures hors `a_postuler`, jours calendaires du
 *   fuseau du navigateur ; les 7 jours incluent aujourd'hui, moyenne à 1 décimale
 */

import { STATUT_LABELS } from '../constants.js';
import { parseApplicationDate } from './applicationDates.js';

export { parseApplicationDate } from './applicationDates.js';

export const RELANCE_DAYS = 14;

const WAITING_STATUTS = new Set(['a_postuler', 'candidature_envoyee']);
const RESPONDED_STATUTS = new Set(['reponse_recue', 'interview', 'offre', 'refus']);

function resolveStatut(app) {
  const s = app?.statut;
  return s && s in STATUT_LABELS ? s : 'candidature_envoyee';
}

/**
 * @param {object} app
 * @param {{ now?: Date, relanceDays?: number }} [opts]
 */
export function isApplicationToFollowUp(app, { now = new Date(), relanceDays = RELANCE_DAYS } = {}) {
  if (!app || app.archived) return false;
  if (!WAITING_STATUTS.has(resolveStatut(app))) return false;
  const ref = parseApplicationDate(app.date_envoi || app.date);
  if (!ref) return false;
  const ms = now.getTime() - ref.getTime();
  return ms >= relanceDays * 24 * 60 * 60 * 1000;
}

/**
 * Accent bordure gauche carte : offre | refus | relancer | null.
 * @param {object} app
 * @param {{ now?: Date }} [opts]
 * @returns {'offre' | 'refus' | 'relancer' | null}
 */
export function getApplicationCardAccent(app, { now = new Date() } = {}) {
  if (!app || app.archived) return null;
  const statut = resolveStatut(app);
  if (statut === 'offre') return 'offre';
  if (statut === 'refus') return 'refus';
  if (isApplicationToFollowUp(app, { now })) return 'relancer';
  return null;
}

/**
 * @param {object[]} applications
 * @param {{ now?: Date, relanceDays?: number }} [opts]
 */
export function computeApplicationMetrics(applications, { now = new Date(), relanceDays = RELANCE_DAYS } = {}) {
  const list = Array.isArray(applications) ? applications : [];
  const active = list.filter((a) => a && !a.archived);

  let toFollowUp = 0;
  let sent = 0;
  let responded = 0;
  let sentToday = 0;
  let sentLast7Days = 0;
  const delays = [];
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);

  for (const app of active) {
    const statut = resolveStatut(app);
    if (isApplicationToFollowUp(app, { now, relanceDays })) toFollowUp += 1;

    if (statut === 'a_postuler') continue;
    sent += 1;
    const envoi = parseApplicationDate(app.date_envoi || app.date);
    if (envoi && envoi.getTime() <= now.getTime()) {
      if (envoi >= todayStart) sentToday += 1;
      if (envoi >= weekStart) sentLast7Days += 1;
    }
    if (!RESPONDED_STATUTS.has(statut)) continue;
    responded += 1;

    const reponse = parseApplicationDate(app.date_reponse);
    if (envoi && reponse && reponse.getTime() >= envoi.getTime()) {
      delays.push((reponse.getTime() - envoi.getTime()) / (24 * 60 * 60 * 1000));
    }
  }

  return {
    total: active.length,
    toFollowUp,
    responseRatePct: sent > 0 ? Math.round((responded / sent) * 100) : null,
    avgResponseDays: delays.length > 0 ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : null,
    sent,
    responded,
    sentToday,
    sentPerDayLast7Days: Math.round((sentLast7Days / 7) * 10) / 10,
  };
}

export const GOAL_PERIOD_LABELS = { day: "aujourd'hui", week: 'cette semaine', month: 'ce mois-ci' };

/**
 * Début de la période d'objectif en cours (AXE-1321), fuseau du navigateur :
 * jour = minuit, semaine = lundi minuit, mois = 1er à minuit.
 * @param {'day' | 'week' | 'month'} period
 * @param {Date} [now]
 */
export function getGoalPeriodStart(period, now = new Date()) {
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  const dayOffset = period === 'week' ? (now.getDay() + 6) % 7 : 0;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
}

/**
 * Candidatures envoyées pendant la période en cours (date d'envoi, hors « À postuler »),
 * archivées comprises : une candidature envoyée puis archivée compte toujours.
 * @param {object[]} applications
 * @param {'day' | 'week' | 'month'} period
 * @param {{ now?: Date }} [opts]
 */
export function countSentInGoalPeriod(applications, period, { now = new Date() } = {}) {
  const start = getGoalPeriodStart(period, now);
  return (Array.isArray(applications) ? applications : []).filter((app) => {
    if (!app || resolveStatut(app) === 'a_postuler') return false;
    const envoi = parseApplicationDate(app.date_envoi || app.date);
    return Boolean(envoi) && envoi >= start && envoi <= now;
  }).length;
}
