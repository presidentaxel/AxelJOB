/**
 * Mes candidatures sur téléphone (AXE-1512) : liste en filets, statut au doigt
 * (feuille du bas), détail plein écran, recherche et archives.
 * Critères : à 360 px aucun débordement, cibles de 44 px, statut et détail en deux appuis au plus.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const APPS = [
  { id: 'a1', poste: 'Chargée de communication', entreprise: 'Acme', statut: 'candidature_envoyee', date: '2026-12-01' },
  { id: 'a2', poste: 'Chargée de relations presse', entreprise: 'Hooli', statut: 'a_postuler', date: '2026-12-08' },
  { id: 'a3', poste: 'Responsable marketing digital et contenus multicanal', entreprise: 'Initech Solutions Internationales', statut: 'interview', date: '2026-11-20' },
  { id: 'a4', poste: 'Community manager', entreprise: 'Globex', statut: 'refus', date: '2026-11-02', archived: true },
];

test.use({ viewport: { width: 360, height: 780 } });

async function open(page) {
  const patches = [];
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': APPS,
    'GET /api/applications/a1': APPS[0],
    'PATCH /api/applications/a1': (route) => {
      patches.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    },
  });
  await page.goto('/app/candidatures');
  await expect(page.locator('.candidatures-list-card').first()).toBeVisible();
  return patches;
}

const row = (page, poste) => page.locator('.candidatures-list-card', { hasText: poste });

test('liste en filets : poste, entreprise, statut et date, sans débordement, cibles de 44 px', async ({ page }) => {
  await open(page);
  const r = row(page, 'Chargée de communication');
  await expect(r).toContainText('Acme');
  await expect(r.getByRole('button', { name: /Statut : Candidature envoyée/ })).toBeVisible();
  await expect(r.locator('time')).toBeVisible();
  // Ligne pleine largeur (filet, pas de carte en retrait).
  const box = await r.boundingBox();
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.width).toBeGreaterThanOrEqual(358);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const rowsOverflow = await page.locator('.candidatures-list-card').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length);
  expect(rowsOverflow).toBe(0);

  const targets = [
    ...await page.locator('.candidatures-list-statut-trigger').all(),
    ...await page.locator('.candidatures-list-card .app-to-apply-actions button').all(),
    page.getByRole('searchbox', { name: 'Filtrer les candidatures' }),
  ];
  for (const t of targets) {
    const b = await t.boundingBox();
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
});

test('changer un statut en deux appuis (feuille du bas)', async ({ page }) => {
  const patches = await open(page);
  await row(page, 'Chargée de communication').getByRole('button', { name: /Statut :/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'Chargée de communication' });
  await expect(sheet.getByRole('radio', { name: 'Candidature envoyée' })).toHaveAttribute('aria-checked', 'true');
  const opt = sheet.getByRole('radio', { name: 'Réponse reçue' });
  expect((await opt.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await opt.tap();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => patches).toContainEqual({ statut: 'reponse_recue' });
});

test('ouvrir le détail en un appui, en plein écran', async ({ page }) => {
  await open(page);
  await row(page, 'Chargée de communication').tap({ position: { x: 120, y: 20 } });
  const modal = page.locator('.application-detail-modal');
  await expect(modal).toBeVisible();
  const b = await modal.boundingBox();
  expect(b.x).toBe(0);
  expect(b.y).toBe(0);
  expect(b.width).toBe(360);
  expect(b.height).toBeGreaterThanOrEqual(779);
  await page.getByRole('button', { name: 'Fermer' }).tap();
  await expect(modal).toHaveCount(0);
});

test('recherche, sans archivées sur téléphone', async ({ page }) => {
  await open(page);
  await page.getByRole('searchbox', { name: 'Filtrer les candidatures' }).fill('Hooli');
  await expect(page.locator('.candidatures-list-card').filter({ visible: true })).toHaveCount(1);
  await expect(row(page, 'Chargée de relations presse')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Filtrer les candidatures' }).fill('');

  await expect(page.getByText('Community manager')).toHaveCount(0);
  // Barre réduite au total et à la recherche sur téléphone (#397) : pas de bouton « Archivées ».
  await expect(page.getByRole('button', { name: /^Archivées/ })).toBeHidden();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('replier puis déplier une section', async ({ page }) => {
  await open(page);
  const toggle = page.getByRole('button', { name: /^Candidatures/ }).filter({ visible: true }).first();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(row(page, 'Chargée de communication')).toBeVisible();
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(row(page, 'Chargée de communication')).toBeHidden();
  await toggle.tap();
  await expect(row(page, 'Chargée de communication')).toBeVisible();
});
