/**
 * Navigation sur téléphone (AXE-1302) : onglets en bas, barre du haut réduite.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const API = {
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'GET /api/usage': { plan: 'free', adaptations_used: 1, adaptations_limit: 3, adaptations_quota_remaining: 2 },
};

const TABS = [
  ['Adapter', /\/app\/cv$/],
  ['Candidatures', /\/app\/postule$/],
  ['Profil', /\/app\/profil$/],
  ['Compte', /\/app\/compte\/parametres$/],
];

for (const width of [390, 360]) {
  test.describe(`${width} px de large`, () => {
    test.use({ viewport: { width, height: 800 } });

    test.beforeEach(async ({ page }) => {
      await mockSupabase(page);
      await signInWithStoredSession(page);
      await mockApi(page, API);
    });

    test('chaque écran principal en un geste, compteur visible', async ({ page }) => {
      await page.goto('/app/postule');
      const tabbar = page.getByRole('navigation', { name: 'Navigation principale' });
      await expect(page.locator('.topbar')).toContainText('2 restantes');
      await expect(page.locator('.topbar-nav')).toHaveCount(0);
      for (const [label, url] of TABS) {
        const tab = tabbar.getByRole('link', { name: label });
        const box = await tab.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        await tab.tap();
        await expect(page).toHaveURL(url);
        await expect(tab).toHaveClass(/active/);
      }
    });

    test('le contenu ne passe pas sous les onglets', async ({ page }) => {
      await page.goto('/app/compte/parametres');
      const signOut = page.getByRole('button', { name: 'Se déconnecter' });
      await signOut.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const tabTop = (await page.locator('.app-tabbar').boundingBox()).y;
      const btn = await signOut.boundingBox();
      expect(btn.y + btn.height).toBeLessThanOrEqual(tabTop);
    });

    test('déconnexion depuis l’onglet Compte', async ({ page }) => {
      await page.goto('/app/compte/parametres');
      await page.getByRole('button', { name: 'Se déconnecter' }).tap();
      await expect(page.getByRole('dialog')).toBeVisible();
    });
  });
}
