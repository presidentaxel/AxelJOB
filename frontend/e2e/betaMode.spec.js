/**
 * Choix « Nouvel éditeur » mémorisé par compte (AXE-1506), sur ordinateur.
 * Supabase et backend simulés (mobile/mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES, USER } from './mobile/mockApp.js';

const API = {
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'GET /api/usage': { plan: 'free', adaptations_used: 0, adaptations_limit: 3, adaptations_quota_remaining: 3 },
};

test.beforeEach(async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, API);
});

test('un nouveau compte ouvre l’éditeur classique même si un autre compte du navigateur a activé le Beta', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('cv_bot_beta_mode_v1', '1');
    window.localStorage.setItem('cv_bot_beta_mode_v1_autre-compte', '1');
  });
  await page.goto('/app/profil');
  await expect(page.locator('.view-profil.active')).toBeVisible();
  await expect(page.getByTestId('beta-mode-toggle-input').first()).not.toBeChecked();
  await expect(page.locator('.cv-editor-beta')).toHaveCount(0);
});

test('le compte qui a activé le Beta le retrouve', async ({ page }) => {
  await page.addInitScript((id) => window.localStorage.setItem(`cv_bot_beta_mode_v1_${id}`, '1'), USER.id);
  await page.goto('/app/profil');
  await expect(page.locator('.cv-editor-beta').first()).toBeVisible();
});
