/**
 * Parcours principal sur téléphone (390 × 844), AXE-1306 :
 * connexion, adaptation, téléchargement, candidatures.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import {
  mockSupabase,
  signInWithStoredSession,
  mockApi,
  PROFILE_CV,
  TEMPLATES,
  USER,
} from './mockApp.js';

const ADAPTED_CV = { ...PROFILE_CV, title: 'Chargée de communication digitale' };

const ADAPT_STREAM = [
  { type: 'started', step_labels: ['Adapter le titre'] },
  {
    type: 'result',
    data: {
      cv: ADAPTED_CV,
      adaptation_id: 'adapt_e2e',
      rapport: { score_global: 82 },
      rapport_before: { score_global: 61 },
      export_hints: { poste: 'Chargée de communication', entreprise: 'Acme', entreprise_confidence: 1, adaptation_id: 'adapt_e2e' },
    },
  },
].map((m) => JSON.stringify(m)).join('\n') + '\n';

const APPLICATION = {
  id: 'app_e2e',
  poste: 'Chargée de communication',
  entreprise: 'Acme',
  statut: 'a_postuler',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

const BASE_API = {
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'POST /api/render-html': (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
};

/** La page ne défile pas à l'horizontale (écran ouvert sur téléphone). */
async function expectNoHorizontalScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test('connexion par e-mail puis arrivée dans l’app', async ({ page }) => {
  await mockSupabase(page);
  await mockApi(page, BASE_API);
  await page.goto('/login');
  await page.getByRole('textbox', { name: /Email/ }).fill(USER.email);
  await page.getByRole('textbox', { name: /Mot de passe/ }).fill('mot-de-passe-e2e');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/app\//);
  await expect(page.getByRole('heading', { name: 'Adapter mon CV' })).toBeVisible();
});

test('adapter un CV à une annonce puis télécharger le PDF', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  const calls = await mockApi(page, {
    ...BASE_API,
    'POST /api/adapt-plan': {
      plan_id: 'plan_e2e',
      todo: [{ id: 'titre', label: 'Adapter le titre' }],
      assistant_message: "Voici le plan d'adaptation.",
      cv_language: 'fr',
      offer_language: 'fr',
    },
    'POST /api/adapt-run-stream': (route) => route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ADAPT_STREAM }),
    'POST /api/pdf': (route) => route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="cv.pdf"', 'X-CV-PDF-Engine': 'weasyprint' },
      body: '%PDF-1.4 e2e',
    }),
  });

  await page.goto('/app/cv');
  const annonce = page.getByRole('textbox').last();
  await annonce.fill('Chargé de communication chez Acme. Missions : réseaux sociaux, événements.');
  await annonce.press('Enter');
  await page.getByRole('button', { name: 'Valider et lancer' }).click();
  // Le CV adapté s'ouvre en plein écran depuis sa bulle dans le chat (AXE-1303).
  await page.getByRole('button', { name: /Voir, changer de modèle, télécharger/ }).click();
  await expect(page.getByRole('button', { name: /61\s*→\s*82\/100/ })).toBeVisible();

  await page.getByRole('button', { name: 'Télécharger le PDF' }).click();
  // Fenêtres d'avant export (première fois) : on les passe comme un utilisateur.
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('dialog', { name: "Avant l'export" }).getByRole('button', { name: 'Valider et continuer' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: "J'ai compris, télécharger" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  expect(calls).toContain('POST /api/pdf');
});

test('suivre ses candidatures', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, { ...BASE_API, 'GET /api/applications': [APPLICATION] });
  await page.goto('/app/candidatures');
  await expect(page.getByText('Chargée de communication').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText('Acme').filter({ visible: true }).first()).toBeVisible();
  // Écran ouvert sur téléphone : rien ne déborde à l'horizontale.
  await expectNoHorizontalScroll(page);
});

test('éditeur de mise en page : pas d’interrupteur Beta, profil en mode classique', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await page.addInitScript((id) => window.localStorage.setItem(`cv_bot_beta_mode_v1_${id}`, '1'), USER.id);
  await mockApi(page, BASE_API);
  await page.goto('/app/profil');
  await expect(page.locator('.view-profil.active')).toBeVisible();
  await expect(page.getByTestId('beta-mode-toggle-input')).toHaveCount(0);
  await expect(page.locator('.cv-editor-beta')).toHaveCount(0);
});

test('candidatures : « Ajouter » à droite, menu dans l’écran, barre réduite au total et à la recherche', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, { ...BASE_API, 'GET /api/usage': { adaptations_used: 0, plan: 'free' }, 'GET /api/applications': [APPLICATION] });
  await page.goto('/app/candidatures');
  const add = page.getByRole('button', { name: /^Ajouter/ });
  const title = page.getByRole('heading', { name: 'Mes candidatures' });
  const [a, t] = [await add.boundingBox(), await title.boundingBox()];
  expect(a.x).toBeGreaterThan(t.x + t.width);
  expect(Math.abs((a.y + a.height / 2) - (t.y + t.height / 2))).toBeLessThan(12);
  await add.click();
  const menu = (await page.locator('.candidatures-add-menu-panel').boundingBox());
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(360);
  await page.keyboard.press('Escape');
  await expect(page.locator('.candidatures-metric-total')).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Filtrer les candidatures' })).toBeVisible();
  await expect(page.locator('.candidatures-stats')).toBeHidden();
  await expect(page.getByText('Afficher les archivées')).toBeHidden();
  await expect(page.getByText('À relancer', { exact: true })).toBeHidden();
  const banner = await page.locator('.view-candidatures .zero-adapt-banner--compact').boundingBox();
  expect(banner.x).toBeGreaterThanOrEqual(10);
  expect(banner.x + banner.width).toBeLessThanOrEqual(350);
  await expectNoHorizontalScroll(page);
});

test('candidatures vides : seul l’état vide s’affiche, pas la liste par statut', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, { ...BASE_API, 'GET /api/applications': [] });
  await page.goto('/app/candidatures');
  await expect(page.locator('.view-candidatures .applications-empty-state')).toBeVisible();
  await expect(page.locator('.candidatures-board')).toHaveCount(0);
});
