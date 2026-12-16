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

// Chaque écran a son titre d'onglet, remis à jour sans rechargement (AXE-1567).
const TABS = [
  ['Adapter', /\/app\/cv$/, 'Adapter mon CV | AxeL Job'],
  ['Candidatures', /\/app\/candidatures$/, 'Candidatures | AxeL Job'],
  ['Profil', /\/app\/profil$/, 'Profil | AxeL Job'],
  ['Compte', /\/app\/compte\/parametres$/, 'Paramètres | AxeL Job'],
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
      await page.goto('/app/candidatures');
      const tabbar = page.getByRole('navigation', { name: 'Navigation principale' });
      await expect(page.locator('.topbar')).toContainText('2 restantes');
      await expect(page.locator('.topbar-nav')).toHaveCount(0);
      for (const [label, url, title] of TABS) {
        const tab = tabbar.getByRole('link', { name: label });
        const box = await tab.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        await tab.tap();
        await expect(page).toHaveURL(url);
        await expect(tab).toHaveClass(/active/);
        await expect(page).toHaveTitle(title);
      }
    });

    test('AXE-1567 : l’ancienne adresse /app/postule mène aux candidatures', async ({ page }) => {
      await page.goto('/app/postule?filtre=1');
      await expect(page).toHaveURL(/\/app\/candidatures\?filtre=1$/);
      await expect(page).toHaveTitle('Candidatures | AxeL Job');
      await expect(page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Candidatures' })).toHaveClass(/active/);
    });

    test('AXE-1567 : l’onglet Support a son titre', async ({ page }) => {
      await page.goto('/app/compte/support');
      await expect(page).toHaveTitle('Support | AxeL Job');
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
