/**
 * Adapter mon CV, écran vide (AXE-1572) : une action sous les 3 étapes
 * (exemple d'annonce ou offre gardée), et page A4 en squelette tant que l'aperçu charge.
 * Supabase et backend simulés (mobile/mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mobile/mockApp.js';

async function open(page, applications, previewGate) {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  const html = (route) => (previewGate || Promise.resolve()).then(() => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }));
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': applications,
    'GET /api/applications/app_saved': { id: 'app_saved', poste: 'Chargée de projet', description_full: 'Annonce gardée pour plus tard' },
    'GET /api/cv/preview': html,
    'POST /api/render-html': html,
  });
  await page.goto('/app/cv');
}

test('sans candidature : un exemple remplit le champ, sans rien envoyer', async ({ page }) => {
  let release;
  await open(page, [], new Promise((r) => { release = r; }));
  await expect(page.locator('.preview-iframe-wrap--loading .preview-a4-skeleton')).toBeVisible();
  release();
  await expect(page.locator('.preview-a4-skeleton')).toHaveCount(0);
  await page.getByRole('button', { name: 'Assistant·e commercial·e' }).click();
  await expect(page.getByPlaceholder(/Colle une offre/)).toHaveValue(/^Assistant·e commercial·e \(alternance/);
  await expect(page.locator('.cv-chat-msg')).toHaveCount(0);
});

test('offre gardée « À postuler » : on la reprend en un clic', async ({ page }) => {
  await open(page, [
    { id: 'app_old', poste: 'Ancienne', statut: 'candidature_envoyee', date: '2026-12-01', created_at: '2026-12-01' },
    { id: 'app_saved', poste: 'Chargée de projet', entreprise: 'Acme', statut: 'a_postuler', date: '2026-12-10', created_at: '2026-12-10' },
  ]);
  await page.getByRole('button', { name: 'Chargée de projet - Acme' }).click();
  await expect(page.getByPlaceholder(/Colle une offre/)).toHaveValue('Annonce gardée pour plus tard');
});
