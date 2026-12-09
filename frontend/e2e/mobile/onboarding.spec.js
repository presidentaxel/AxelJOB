/**
 * Inscription et aide Support sur téléphone (AXE-1304) ; le tutoriel est dans tutoriel.spec.js. Supabase et backend simulés.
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
