/** Fenêtre unique avant l'export du CV adapté : PDF, Word ou dossier complet (AXE-1726). */
import { STORAGE_EXPORT_ATS_BLOCK_SNOOZE } from '../constants.js';

/** « 1 » une fois le choix du bloc mots-clés ATS validé : ensuite on reprend l'option du modèle. */
export const STORAGE_EXPORT_ATS_CHOICE_DONE = 'export_ats_block_choice_done';

/** Seuil de confiance sur l'entreprise déduite de l'annonce : en dessous, on la fait vérifier. */
export const EXPORT_ENTREPRISE_CONFIDENCE_OK = 0.62;

/** Nombre d'exports pendant lesquels on rappelle que le CV est généré par IA. */
export const EXPORT_DISCLAIMER_COUNT = 3;

/** Choix déjà fait : nouvelle clé, ou ancien « ne plus afficher 7 jours » (déjà validé une fois). */
export function isAtsChoiceDone(storage) {
  try {
    return storage.getItem(STORAGE_EXPORT_ATS_CHOICE_DONE) === '1'
      || parseInt(storage.getItem(STORAGE_EXPORT_ATS_BLOCK_SNOOZE) || '0', 10) > 0;
  } catch {
    return false;
  }
}

/**
 * Ce que la fenêtre avant export doit demander. `open` faux = export direct.
 * Le dossier complet n'a jamais demandé l'entreprise ni affiché l'avertissement IA.
 */
export function exportPromptNeeds({ format, entreprise, entrepriseConfidence, entrepriseTouched, atsChoiceDone, exportCount }) {
  const isDossier = format === 'dossier';
  const askEntreprise = !isDossier && !entrepriseTouched
    && (!(entreprise || '').trim() || !(entrepriseConfidence >= EXPORT_ENTREPRISE_CONFIDENCE_OK));
  const askAts = !atsChoiceDone;
  const showDisclaimer = !isDossier && !(exportCount >= EXPORT_DISCLAIMER_COUNT);
  return { open: askEntreprise || askAts || showDisclaimer, askEntreprise, askAts, showDisclaimer };
}
