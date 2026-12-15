/**
 * Nouvel accord aux CGU (AXE-1636). Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const FREE = { plan: 'free', adaptations_used: 1, adaptations_limit: 3, adaptations_quota_remaining: 2 };
const base = {
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'GET /api/usage': FREE,
};
const gate = (page) => page.getByRole('dialog', { name: /conditions d’utilisation/ });

test.use({ viewport: { width: 360, height: 780 } });

test.beforeEach(async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
});

test('compte à jour : pas d’écran CGU', async ({ page }) => {
  await mockApi(page, { ...base, 'GET /api/account/cgu': { version: '2026-03-21', accepted: true, changes: [] } });
  await page.goto('/app/cv');
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(gate(page)).toHaveCount(0);
});

test('compte en retard : écran bloquant, sortie vers Compte, puis accord enregistré', async ({ page }) => {
  let posted = null;
  await mockApi(page, {
    ...base,
    'GET /api/account/cgu': { version: '2026-03-21', accepted: false, changes: [] },
    'POST /api/account/cgu': (route) => {
      posted = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: '2026-03-21', accepted: true }) });
    },
  });
  await page.goto('/app/cv');
  await expect(gate(page)).toBeVisible();
  await expect(gate(page)).toContainText('21 mars 2026');
  await expect(gate(page).getByRole('link', { name: 'Lire les CGU' })).toHaveAttribute('href', '/cgu');

  // Sortie : la page Compte reste accessible pour résilier ou supprimer le compte.
  await gate(page).getByRole('button', { name: 'Résilier ou supprimer mon compte' }).tap();
  await expect(page).toHaveURL(/\/app\/compte\/parametres$/);
  await expect(gate(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Supprimer le compte' })).toBeVisible();

  await page.goto('/app/cv');
  await expect(gate(page)).toBeVisible();
  await gate(page).getByRole('button', { name: 'J’accepte les CGU' }).tap();
  await expect(gate(page)).toHaveCount(0);
  expect(posted).toEqual({ version: '2026-03-21' });
});
