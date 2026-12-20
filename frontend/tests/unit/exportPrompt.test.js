/** Fenêtre unique avant l'export (AXE-1726). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { exportPromptNeeds, isAtsChoiceDone, STORAGE_EXPORT_ATS_CHOICE_DONE } from '../../src/lib/exportPrompt.js';
import { STORAGE_EXPORT_ATS_BLOCK_SNOOZE } from '../../src/constants.js';

const known = { entreprise: 'Acme', entrepriseConfidence: 0.9, entrepriseTouched: false, atsChoiceDone: true, exportCount: 5 };

const store = (values) => ({ getItem: (k) => (k in values ? values[k] : null) });

test('entreprise connue et choix ATS déjà fait : export direct', () => {
  for (const format of ['pdf', 'docx', 'dossier']) {
    assert.equal(exportPromptNeeds({ ...known, format }).open, false, format);
  }
});

test('premier export : une seule fenêtre avec entreprise, choix ATS et avertissement', () => {
  const n = exportPromptNeeds({ format: 'pdf', entreprise: '', entrepriseConfidence: 0, entrepriseTouched: false, atsChoiceDone: false, exportCount: 0 });
  assert.deepEqual(n, { open: true, askEntreprise: true, askAts: true, showDisclaimer: true });
});

test('entreprise incertaine : on la demande, sauf si déjà saisie à la main', () => {
  assert.equal(exportPromptNeeds({ ...known, format: 'pdf', entrepriseConfidence: 0.3 }).askEntreprise, true);
  assert.equal(exportPromptNeeds({ ...known, format: 'docx', entreprise: '  ' }).askEntreprise, true);
  assert.equal(exportPromptNeeds({ ...known, format: 'pdf', entreprise: '', entrepriseTouched: true }).open, false);
});

test('choix ATS seul manquant : fenêtre sans champ entreprise', () => {
  const n = exportPromptNeeds({ ...known, format: 'pdf', atsChoiceDone: false });
  assert.deepEqual(n, { open: true, askEntreprise: false, askAts: true, showDisclaimer: false });
});

test('dossier complet : ni entreprise ni avertissement, seulement le choix ATS', () => {
  const n = exportPromptNeeds({ format: 'dossier', entreprise: '', entrepriseConfidence: 0, atsChoiceDone: false, exportCount: 0 });
  assert.deepEqual(n, { open: true, askEntreprise: false, askAts: true, showDisclaimer: false });
});

test('choix ATS mémorisé : nouvelle clé ou ancien report de 7 jours', () => {
  assert.equal(isAtsChoiceDone(store({})), false);
  assert.equal(isAtsChoiceDone(store({ [STORAGE_EXPORT_ATS_CHOICE_DONE]: '1' })), true);
  assert.equal(isAtsChoiceDone(store({ [STORAGE_EXPORT_ATS_BLOCK_SNOOZE]: '1766000000000' })), true);
  assert.equal(isAtsChoiceDone({ getItem: () => { throw new Error('bloqué'); } }), false);
});
