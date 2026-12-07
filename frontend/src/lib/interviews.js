/**
 * Entretiens d'une candidature (AXE-1317) : liste `interviews` de
 * { id, etape, mode, date, ressenti }. L'étape est le champ principal.
 */

export const INTERVIEW_ETAPES = ['RH', 'Round 1', 'Round 2', 'Technique / cas pratique', 'Final', 'Autre'];
export const INTERVIEW_MODES = ['Téléphone', 'Visio', 'Présentiel', 'Autre'];

export const EMPTY_INTERVIEW = { etape: '', mode: '', date: '', ressenti: '' };

/**
 * Dernière étape atteinte, pour la carte du board : entretien le plus récent par date,
 * à date égale ou sans date le dernier enregistré.
 * @param {object[] | null | undefined} interviews
 * @returns {string}
 */
export function getLastInterviewStage(interviews) {
  const list = Array.isArray(interviews) ? interviews.filter((i) => i && i.etape) : [];
  let last = null;
  for (const item of list) {
    if (!last || (item.date || '') >= (last.date || '')) last = item;
  }
  return last ? last.etape : '';
}
