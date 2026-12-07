/**
 * Métriques actionnables du board Mes candidatures (AXE-378).
 *
 * Définitions (candidatures non archivées) :
 * - total : toutes
 * - à relancer : statut `a_postuler` | `candidature_envoyee` et date d’envoi
 *   (ou `date` liste) ≥ {@link RELANCE_DAYS} jours
 * - taux de réponse : (réponse reçue | entretien | offre | refus)
 *   / (toutes sauf `a_postuler` et désistements), en % arrondi
 * - taux de refus (AXE-1318) : refus / (toutes sauf `a_postuler` et désistements)
 * - taux de désistement : désistements / (toutes sauf `a_postuler`)
 * - délai moyen : moyenne des (date_reponse − date_envoi) en jours entiers,
 *   uniquement si les deux dates sont présentes (sinon null), hors désistements
 */

import { STATUT_LABELS } from '../constants.js';
import { parseApplicationDate } from './applicationDates.js';

export { parseApplicationDate } from './applicationDates.js';

export const RELANCE_DAYS = 14;

const WAITING_STATUTS = new Set(['a_postuler', 'candidature_envoyee']);
const RESPONDED_STATUTS = new Set(['reponse_recue', 'interview', 'offre', 'refus']);

/** Raison « Sans suite » d'un désistement (AXE-1318), stockée dans `refus_raison_type`. */
export const DESISTEMENT_RAISON = "J'ai quitté le processus";

function resolveStatut(app) {
  const s = app?.statut;
  return s && s in STATUT_LABELS ? s : 'candidature_envoyee';
}

/** Candidature « Sans suite » que l'utilisateur a quittée lui-même. */
export function isDesistement(app) {
  return resolveStatut(app) === 'refus' && app?.refus_raison_type === DESISTEMENT_RAISON;
}

/**
 * Badge « Sans suite » de la carte : désistement, refus direct ou refus après entretiens
 * (nombre d'entretiens enregistrés, AXE-1317). '' hors « Sans suite ».
 * @param {object} app
 * @returns {{ kind: 'desistement' | 'refus_direct' | 'refus_entretiens', label: string } | null}
 */
export function getSansSuiteBadge(app) {
  if (!app || resolveStatut(app) !== 'refus') return null;
  if (isDesistement(app)) return { kind: 'desistement', label: 'Désistement' };
  const n = Array.isArray(app.interviews) ? app.interviews.length : 0;
  if (n === 0) return { kind: 'refus_direct', label: 'Refus direct' };
  return { kind: 'refus_entretiens', label: `Refus après ${n} entretien${n > 1 ? 's' : ''}` };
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
 * Accent bordure gauche carte : offre | refus | relancer | null (désistement : null).
 * @param {object} app
 * @param {{ now?: Date }} [opts]
 * @returns {'offre' | 'refus' | 'relancer' | null}
 */
export function getApplicationCardAccent(app, { now = new Date() } = {}) {
  if (!app || app.archived) return null;
  const statut = resolveStatut(app);
  if (statut === 'offre') return 'offre';
  if (statut === 'refus') return isDesistement(app) ? null : 'refus';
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
  let refused = 0;
  let desisted = 0;
  const delays = [];

  for (const app of active) {
    const statut = resolveStatut(app);
    if (isApplicationToFollowUp(app, { now, relanceDays })) toFollowUp += 1;

    if (statut === 'a_postuler') continue;
    sent += 1;
    if (isDesistement(app)) {
      desisted += 1;
      continue;
    }
    if (!RESPONDED_STATUTS.has(statut)) continue;
    responded += 1;
    if (statut === 'refus') refused += 1;

    const envoi = parseApplicationDate(app.date_envoi || app.date);
    const reponse = parseApplicationDate(app.date_reponse);
    if (envoi && reponse && reponse.getTime() >= envoi.getTime()) {
      delays.push((reponse.getTime() - envoi.getTime()) / (24 * 60 * 60 * 1000));
    }
  }

  const responseBase = sent - desisted;
  const pct = (n, base) => (base > 0 ? Math.round((n / base) * 100) : null);
  return {
    total: active.length,
    toFollowUp,
    responseRatePct: pct(responded, responseBase),
    refusalRatePct: pct(refused, responseBase),
    desistementRatePct: pct(desisted, sent),
    avgResponseDays: delays.length > 0 ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : null,
    sent,
    responded,
    refused,
    desisted,
  };
}
