/** Arrêter une adaptation en cours sur ordinateur (AXE-1655). */
import { test } from '@playwright/test';
import { stopThenRelaunch } from './mobile/arreterAdaptation.shared.js';

test('arrêter pendant l’adaptation : retour au plan, annonce gardée, relance possible', async ({ page }) => {
  await stopThenRelaunch(page);
});
