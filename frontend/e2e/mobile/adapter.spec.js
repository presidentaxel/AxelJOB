/**
 * Adapter un CV depuis son téléphone (AXE-1303), de 360 à 430 px de large :
 * annonce, CV adapté, aperçu A4 à la largeur de l'écran, téléchargement PDF / Word.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const ADAPT_STREAM = [
  { type: 'started', step_labels: ['Adapter le titre'] },
  {
    type: 'result',
    data: {
      cv: { ...PROFILE_CV, title: 'Chargée de communication digitale' },
      adaptation_id: 'adapt_e2e',
      rapport: { score_global: 82 },
      rapport_before: { score_global: 61 },
      export_hints: { poste: 'Chargée de communication', entreprise: 'Acme', entreprise_confidence: 1, adaptation_id: 'adapt_e2e' },
    },
  },
].map((m) => JSON.stringify(m)).join('\n') + '\n';

const file = (contentType, filename, body) => (route) => route.fulfill({
  status: 200,
  headers: { 'Content-Type': contentType, 'Content-Disposition': `attachment; filename="${filename}"`, 'X-CV-PDF-Engine': 'weasyprint' },
  body,
});

const API = {
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'POST /api/render-html': (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
  'POST /api/adapt-plan': {
    plan_id: 'plan_e2e',
    todo: [{ id: 'titre', label: 'Adapter le titre' }],
    assistant_message: "Voici le plan d'adaptation.",
    cv_language: 'fr',
    offer_language: 'fr',
  },
  'POST /api/adapt-run-stream': (route) => route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ADAPT_STREAM }),
  'POST /api/pdf': file('application/pdf', 'cv.pdf', '%PDF-1.4 e2e'),
  'POST /api/cv-export': file('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'cv.docx', 'PK e2e'),
};

async function expectFitsScreen(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Chaque fenêtre ouverte tient dans l'écran. */
async function expectDialogFits(page) {
  const width = page.viewportSize().width;
  for (const box of await page.locator('[role=dialog]:visible').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
}

async function adapt(page) {
  await page.goto('/app/cv');
  const annonce = page.getByRole('textbox').last();
  await annonce.fill('Chargé de communication chez Acme. Missions : réseaux sociaux, événements.');
  await annonce.press('Enter');
  await page.getByRole('button', { name: 'Valider et lancer' }).click();
  await expect(page.getByRole('button', { name: /61\s*→\s*82\/100/ })).toBeVisible();
}

/** Fenêtres d'avant export (première fois), passées comme un utilisateur. */
async function passPreExportDialogs(page) {
  await expectDialogFits(page);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expectDialogFits(page);
  await page.getByRole('dialog', { name: "Avant l'export" }).getByRole('button', { name: 'Valider et continuer' }).click();
  await expectDialogFits(page);
}

for (const width of [360, 390, 430]) {
  test.describe(`${width} px de large`, () => {
    test.use({ viewport: { width, height: 800 } });

    test.beforeEach(async ({ page }) => {
      await mockSupabase(page);
      await signInWithStoredSession(page);
    });

    test('annonce, CV adapté et PDF sans défilement horizontal', async ({ page }) => {
      const calls = await mockApi(page, API);
      await adapt(page);
      await expectFitsScreen(page);
      // Aperçu : la feuille A4 est réduite à la largeur de l'écran.
      const sheet = await page.locator('.cv-chat-preview .preview-a4-sheet').boundingBox();
      expect(sheet.x).toBeGreaterThanOrEqual(0);
      expect(sheet.x + sheet.width).toBeLessThanOrEqual(width);

      await page.getByRole('button', { name: 'Télécharger le PDF' }).click();
      await passPreExportDialogs(page);
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: "J'ai compris, télécharger" }).click();
      expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
      expect(calls).toContain('POST /api/pdf');
      await expectFitsScreen(page);
    });
  });
}

test.describe('390 px de large', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
    await signInWithStoredSession(page);
  });

  test('télécharger en Word avec le même parcours', async ({ page }) => {
    const calls = await mockApi(page, API);
    await adapt(page);
    await page.getByRole('button', { name: 'Télécharger en Word (.docx)' }).click();
    await expectDialogFits(page);
    await page.getByRole('dialog', { name: 'Le Word n’est pas identique au PDF' }).getByRole('button', { name: 'Télécharger Word' }).click();
    await passPreExportDialogs(page);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: "J'ai compris, télécharger" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.docx$/);
    expect(calls).toContain('POST /api/cv-export');
  });

  test('choix du modèle sans « Nouvel éditeur », même si Beta est activé', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('cv_bot_beta_mode_v1', '1'));
    await mockApi(page, API);
    await page.goto('/app/cv');
    await page.getByRole('button', { name: /^Minimal$/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Choisir un template' });
    await expect(dialog.getByText('Minimal')).toBeVisible();
    await expect(dialog.getByText('Nouvel éditeur')).toHaveCount(0);
    await expectDialogFits(page);
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    await expect(dialog).toHaveCount(0);
  });
});
