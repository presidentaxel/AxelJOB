/**
 * Arrêter une adaptation en cours (AXE-1655), partagé par les tests ordinateur et téléphone.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const ANNONCE = 'Chargé de communication chez Acme. Missions : réseaux sociaux, événements.';

const ADAPT_STREAM = [
  { type: 'started', step_labels: ['Résumé', 'Finalisation'] },
  {
    type: 'result',
    data: {
      cv: { ...PROFILE_CV, title: 'Chargée de communication digitale' },
      adaptation_id: 'adapt_e2e',
      rapport: { score_global: 82 },
      rapport_before: { score_global: 61 },
    },
  },
].map((m) => JSON.stringify(m)).join('\n') + '\n';

/** Lance l'adaptation, l'arrête pendant le flux, vérifie le retour au plan, puis la relance. */
export async function stopThenRelaunch(page) {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  let runs = 0;
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'POST /api/render-html': (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
    'POST /api/adapt-plan': {
      plan_id: 'plan_e2e',
      todo: [{ id: 'rewrite_resume', title: 'Résumé' }],
      assistant_message: "Voici le plan d'adaptation.",
      cv_language: 'fr',
      offer_language: 'fr',
    },
    // Premier lancement : le serveur ne répond jamais (adaptation en cours) ; le second aboutit.
    'POST /api/adapt-run-stream': (route) => {
      runs += 1;
      if (runs === 1) return new Promise(() => {});
      return route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ADAPT_STREAM });
    },
  });
  await page.goto('/app/cv');
  const annonce = page.getByRole('textbox').last();
  await annonce.fill(ANNONCE);
  await annonce.press('Enter');
  await page.getByRole('button', { name: 'Valider et lancer' }).click();

  const stop = page.getByRole('button', { name: 'Arrêter' });
  await expect(stop).toBeVisible();
  await stop.click();

  // Retour au plan : l'annonce est gardée, prête à relancer, sans erreur.
  await expect(page.getByText('Adaptation arrêtée. Elle n’a pas été comptée : tu peux la relancer quand tu veux.')).toBeVisible();
  await expect(stop).toHaveCount(0);
  await expect(page.getByText('Adaptation en cours…')).toHaveCount(0);
  await expect(page.locator('.cv-chat-msg--user').getByText(ANNONCE)).toBeVisible();
  await expect(page.getByText(/Désolé, une erreur/)).toHaveCount(0);
  await expect(page.locator('.cv-chat-error')).toHaveCount(0);

  const relaunch = page.getByRole('button', { name: 'Valider et lancer' });
  await expect(relaunch).toBeEnabled();
  await relaunch.click();
  await expect(page.getByText(/J’ai adapté ton CV à l’offre/)).toBeVisible();
  expect(runs).toBe(2);
}
