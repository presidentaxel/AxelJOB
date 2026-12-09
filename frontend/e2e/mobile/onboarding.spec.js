/**
 * Inscription et tutoriel guidé sur téléphone (AXE-1304). Supabase et backend simulés.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, TEMPLATES, PROFILE_CV } from './mockApp.js';

test.use({ viewport: { width: 375, height: 780 } });

test('inscription : formulaire sans carte, pas de bannière cookies', async ({ page, context }) => {
  await context.clearCookies();
  await mockSupabase(page);
  await mockApi(page, {});
  await page.goto('/inscription?plan=free');
  await expect(page.getByRole('heading', { name: 'Créer un compte' })).toBeVisible();
  const card = await page.locator('.auth-layout-card').evaluate((el) => getComputedStyle(el).borderTopWidth);
  expect(card).toBe('0px');
  await expect(page.locator('#axel-cookie-banner')).toBeHidden();
});

test('tutoriel : le champ du chat, puis le modèle dans l’aperçu plein écran', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, {
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/cv': PROFILE_CV,
    'POST /api/render-html': (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
  });
  await page.addInitScript(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('cv_bot_tour_done')) localStorage.removeItem(k);
  });
  await page.goto('/app/cv');
  const spot = page.locator('.guided-tour-spotlight');
  await expect(page.getByRole('heading', { name: 'Colle une offre d\'emploi' })).toBeVisible();
  // Étape 1 : la pilule du champ, avec sa forme arrondie.
  const composer = await page.locator('.cv-chat-composer').boundingBox();
  await expect.poll(async () => (await spot.boundingBox())?.width).toBeGreaterThan(composer.width);
  expect(parseFloat(await spot.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThan(20);

  // Étape 2 : l'aperçu s'ouvre en plein écran et le bouton Modèle est mis en avant.
  await page.locator('.guided-tour-btn--next').click();
  await expect(page.getByRole('heading', { name: 'Choisis ton modèle' })).toBeVisible();
  await expect(page.locator('.cv-chat-layout--preview-open')).toHaveCount(1);
  const model = await page.locator('.cv-chat-preview .tpl-btn-open-modal').boundingBox();
  await expect.poll(async () => (await spot.boundingBox())?.x).toBeLessThan(model.x);

  // Fin du tutoriel : retour à la conversation.
  await page.locator('.guided-tour-btn--next').click();
  await page.locator('.guided-tour-btn--next').click();
  await expect(page.locator('.cv-chat-layout--preview-open')).toHaveCount(0);
});

test('aide Support sur téléphone : la mise en avant vise une zone visible et entière', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, { 'GET /api/templates': TEMPLATES, 'GET /api/applications': [], 'GET /api/cv': PROFILE_CV });
  const cases = [
    ['Adapter mon CV à une offre', '.cv-chat-composer'],
    ['Exporter en PDF', '.cv-chat-preview .tpl-btn-bar-extra'],
    ['Suivre mes candidatures', '.applications-empty-state'],
  ];
  for (const [topic, target] of cases) {
    await page.goto('/app/compte/support');
    await page.getByRole('button', { name: new RegExp('^' + topic) }).click();
    const spot = page.locator('.guided-tour-spotlight');
    await expect(spot).toBeVisible();
    const el = page.locator(target).filter({ visible: true }).first();
    // La zone englobe toute la cible (le + et le bouton envoyer pour la barre du chat).
    await expect.poll(async () => {
      const [s, t] = [await spot.boundingBox(), await el.boundingBox()];
      return s && t && s.x <= t.x && s.y <= t.y && s.x + s.width >= t.x + t.width && s.y + s.height >= t.y + t.height;
    }).toBe(true);
    await page.getByRole('button', { name: 'Compris' }).click();
  }
});
