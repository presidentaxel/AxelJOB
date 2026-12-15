/** Arrêter une adaptation en cours sur téléphone (AXE-1655), à 390 px. */
import { test } from '@playwright/test';
import { stopThenRelaunch } from './arreterAdaptation.shared.js';

test('arrêter pendant l’adaptation : retour au plan, annonce gardée, relance possible', async ({ page }) => {
  await stopThenRelaunch(page);
});
