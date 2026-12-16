/**
 * Candidatures archivées (AXE-1507) : même carte que le tableau, atténuée,
 * avec le repère « Archivée », sur ordinateur et sur téléphone.
 * Supabase et backend simulés (mobile/mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mobile/mockApp.js';

const ACTIVE = { id: 'app_active', poste: 'Chargée de communication', entreprise: 'Acme', statut: 'candidature_envoyee', date: '2026-12-01' };
const ARCHIVED = { id: 'app_arch', poste: 'Community manager', entreprise: 'Globex', statut: 'refus', date: '2026-11-02', archived: true };

async function openWithArchived(page) {
  let archived = { ...ARCHIVED };
  const patches = [];
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([ACTIVE, archived]) }),
    'PATCH /api/applications/app_arch': (route) => {
      const body = route.request().postDataJSON();
      patches.push(body);
      archived = { ...archived, ...body };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(archived) });
    },
  });
  await page.goto('/app/candidatures');
  return patches;
}

async function checkArchivedCard(page) {
  const patches = await openWithArchived(page);
  const block = page.locator('.kanban-archived');
  // Archivées masquées par défaut (filtre à l'affichage, PR #388).
  await expect(block).toHaveCount(0);
  await page.getByRole('button', { name: /^Archivées/ }).click();

  const card = block.locator('.application-card.archived');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Community manager');
  await expect(card).toContainText('Globex');
  await expect(card.locator('.app-archived-badge')).toHaveText('Archivée');
  // Carte du tableau (variante liste) et non plus une carte écrite à la main.
  await expect(card).toHaveClass(/candidatures-list-card/);
  await expect(card.getByRole('button', { name: /^Statut : Sans suite/ })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Archiver', exact: true })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await card.getByRole('button', { name: 'Désarchiver' }).click();
  await expect.poll(() => patches).toContainEqual({ archived: false });
  await expect(block).toHaveCount(0);
  await expect(page.getByText('Community manager').filter({ visible: true }).first()).toBeVisible();
}

test('ordinateur : carte archivée au rendu du tableau, puis désarchiver', async ({ page }) => {
  await checkArchivedCard(page);
});

test.describe('téléphone', () => {
  test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

  // Sur téléphone, la barre se limite au total et à la recherche : pas d'archivées.
  test('téléphone : pas de bouton « Archivées » ni de carte archivée', async ({ page }) => {
    await mockSupabase(page);
    await signInWithStoredSession(page);
    await mockApi(page, { 'GET /api/cv': PROFILE_CV, 'GET /api/templates': TEMPLATES, 'GET /api/applications': [ARCHIVED] });
    await page.goto('/app/candidatures');
    await expect(page.getByPlaceholder(/Rechercher/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Archivées/ })).toBeHidden();
    await expect(page.getByText('Community manager')).toBeHidden();
  });
});

test('beaucoup d’archivées : on peut défiler jusqu’à la dernière', async ({ page }) => {
  const many = Array.from({ length: 24 }, (_, i) => ({ id: `arch_${i}`, poste: `Archivé ${i}`, entreprise: `X${i}`, statut: 'refus', date: '2026-11-02', archived: true }));
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, { 'GET /api/cv': PROFILE_CV, 'GET /api/templates': TEMPLATES, 'GET /api/applications': many });
  await page.goto('/app/candidatures');
  // Le nombre est juste avant même d'afficher les archivées.
  await expect(page.getByRole('button', { name: /^Archivées/ })).toContainText('24');
  await page.getByRole('button', { name: /^Archivées/ }).click();
  const last = page.getByText('Archivé 23', { exact: true }).filter({ visible: true }).first();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
});

// AXE-1570 : sur ordinateur, une carte change de colonne sans souris (« Déplacer vers… »).
test('ordinateur : changer le statut d’une carte au clavier', async ({ page }) => {
  let active = { ...ACTIVE };
  const patches = [];
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([active]) }),
    'PATCH /api/applications/app_active': (route) => {
      const body = route.request().postDataJSON();
      patches.push(body);
      active = { ...active, ...body };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(active) });
    },
  });
  await page.goto('/app/candidatures');
  const move = page.locator('.kanban-board').getByRole('button', { name: /^Déplacer vers… Statut : Candidature envoyée/ });
  await move.focus();
  await expect(move).toBeVisible();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Chargée de communication' });
  await expect(dialog.getByRole('radio', { name: 'Candidature envoyée' })).toBeFocused();
  await dialog.getByRole('radio', { name: 'Réponse reçue' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => patches).toContainEqual({ statut: 'reponse_recue' });
  await expect(page.locator('.kanban-column--reponse_recue')).toContainText('Chargée de communication');
  await expect(page.getByText('Chargée de communication : statut changé en « Réponse reçue ».')).toBeAttached();
});
