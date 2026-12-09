/**
 * Adapter un CV depuis son téléphone (AXE-1303), de 360 à 430 px de large :
 * une conversation ; le CV adapté s'ouvre en plein écran depuis sa bulle (aperçu A4 à la
 * largeur de l'écran, modèle, téléchargement PDF / Word). Relancer et revenir à une version.
 * Supabase et backend simulés (mockApp.js) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES, USER } from './mockApp.js';

const ADAPT_STREAM = [
  // Trois étapes comme un vrai plan : avec une seule, l'affinage qui suit ne se bloquait pas.
  { type: 'started', step_labels: ['Résumé', 'Expériences', 'ATS'] },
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
    todo: [
      { id: 'rewrite_resume', title: 'Résumé' },
      { id: 'rewrite_experiences', title: 'Expériences' },
      { id: 'optimize_ats', title: 'ATS' },
    ],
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
  // Pas d'aperçu en direct sur téléphone : une réponse, puis la bulle du CV.
  await expect(page.getByText('AxelIA est une IA et peut faire des erreurs.').last()).toBeVisible();
  await expect(page.locator('.cv-chat-preview')).toBeHidden();
}

/** Ouvre le CV en plein écran depuis sa bulle dans le chat. */
async function openCv(page) {
  await page.getByRole('button', { name: /Voir, changer de modèle, télécharger/ }).click();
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
      await openCv(page);
      // Aperçu : la feuille A4 est réduite à la largeur de l'écran.
      // La mise à l'échelle se fait juste après l'affichage : on attend qu'elle soit appliquée.
      const sheet = page.locator('.cv-chat-preview .preview-a4-sheet');
      await expect.poll(async () => (await sheet.boundingBox())?.x).toBeGreaterThanOrEqual(0);
      const box = await sheet.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(width);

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
    await openCv(page);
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
    await page.addInitScript((id) => window.localStorage.setItem(`cv_bot_beta_mode_v1_${id}`, '1'), USER.id);
    await mockApi(page, API);
    await adapt(page);
    await openCv(page);
    await page.getByRole('button', { name: /^Minimal$/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Choisir un template' });
    await expect(dialog.getByText('Minimal')).toBeVisible();
    await expect(dialog.getByText('Nouvel éditeur')).toHaveCount(0);
    await expectDialogFits(page);
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('Conversation à 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
    await signInWithStoredSession(page);
  });

  test('un seul champ : une ligne vide, deux lignes en écrivant, sans les onglets', async ({ page }) => {
    await mockApi(page, API);
    await page.goto('/app/cv');
    const composer = page.locator('.cv-chat-composer');
    await expect(composer.getByRole('button', { name: 'Ajouter une photo ou un fichier' })).toBeVisible();
    await expect(composer.getByRole('button', { name: 'Envoyer' })).toBeVisible();
    await expect(page.locator('.app-tabbar')).toBeVisible();
    // Ouvrir le + n'est pas écrire : la zone reste sur une ligne.
    await composer.getByRole('button', { name: 'Ajouter une photo ou un fichier' }).click();
    await expect(composer).not.toHaveClass(/cv-chat-composer--expanded/);
    await page.keyboard.press('Escape');
    const input = page.getByRole('textbox').last();
    await input.fill('Chargé de communication chez Acme.');
    // Clavier ouvert : les onglets disparaissent, « Garder pour plus tard » sous le texte.
    await expect(page.locator('.app-tabbar')).toBeHidden();
    await expect(composer).toHaveClass(/cv-chat-composer--expanded/);
    const text = await input.boundingBox();
    const save = await composer.getByRole('button', { name: 'Garder pour plus tard' }).boundingBox();
    expect(save.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
  });

  test('le + propose Appareil photo, Photos et Fichiers', async ({ page }) => {
    await mockApi(page, API);
    await page.goto('/app/cv');
    await page.getByRole('button', { name: 'Ajouter une photo ou un fichier' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Appareil photo', 'Photos', 'Fichiers']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('plan gratuit : la relance de trop explique ce que permet Pro', async ({ page }) => {
    const msg = 'Tu as utilisé tes 3 relances gratuites pour cette offre. Avec le plan Pro, tu relances ton CV autant de fois que tu veux.';
    await mockApi(page, {
      ...API,
      'POST /api/adapt-run-stream': (route) => (route.request().postDataJSON().regenerate
        ? route.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ detail: msg }) })
        : API['POST /api/adapt-run-stream'](route)),
    });
    await adapt(page);
    await page.getByRole('button', { name: 'Relancer' }).click();
    await expect(page.locator('.cv-chat-msg--assistant').getByText(msg)).toBeVisible();
    await expect(page.getByText(/Désolé, une erreur/)).toHaveCount(0);
  });

  test('relancer sans consommer, affiner puis revenir à la version d’avant', async ({ page }) => {
    const bodies = [];
    const refined = { ...PROFILE_CV, title: 'Chargée de communication et événementiel' };
    await mockApi(page, {
      ...API,
      'POST /api/adapt-run-stream': (route) => {
        bodies.push(route.request().postDataJSON());
        return API['POST /api/adapt-run-stream'](route);
      },
      'POST /api/adapt-refine': { cv: refined, tweaks: {} },
      'PATCH /api/applications/adapt_e2e': (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      },
    });
    await adapt(page);
    await page.getByRole('button', { name: 'Relancer' }).click();
    await expect(page.getByText('AxelIA est une IA et peut faire des erreurs.')).toHaveCount(3);
    expect(bodies.map((b) => b.regenerate)).toEqual([undefined, true]);

    const input = page.getByRole('textbox').last();
    await input.fill('Mets en avant l’événementiel');
    await input.press('Enter');
    // Le plan déjà exécuté garde ses coches pendant l'affinage.
    await expect(page.locator('.cv-chat-todo-item--done')).toHaveCount(3);
    // L'affinage déroule ses étapes (une toutes les 3,8 s) avant d'afficher le résultat.
    await expect(page.getByText(/C’est fait\./)).toBeVisible({ timeout: 15000 });
    // La réponse d'avant propose d'y revenir ; la dernière peut être relancée.
    await page.getByRole('button', { name: 'Revenir à cette version' }).last().click();
    const restore = bodies.at(-1);
    expect(restore.keep_previous_version).toBe(true);
    expect(restore.full_cv.title).toBe('Chargée de communication digitale');
  });
});

test.describe('Plan à 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
    await signInWithStoredSession(page);
  });

  test('pendant l’adaptation, les étapes ne s’affichent qu’une fois (dans le plan)', async ({ page }) => {
    await mockApi(page, {
      ...API,
      'POST /api/adapt-run-stream': async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        return API['POST /api/adapt-run-stream'](route);
      },
    });
    await page.goto('/app/cv');
    const annonce = page.getByRole('textbox').last();
    await annonce.fill('Chargé de communication chez Acme.');
    await annonce.press('Enter');
    await page.getByRole('button', { name: 'Valider et lancer' }).click();
    // Adaptation en cours (réponse simulée retardée) : un seul suivi des étapes, celui du plan.
    await expect(page.locator('.cv-chat-msg--plan [aria-busy="true"], .cv-chat-plan-progress')).toHaveCount(1);
    expect(await page.locator('.cv-adapt-steps').count()).toBe(0);
    expect(await page.locator('.cv-chat-todo-list').count()).toBe(1);
    await expect(page.getByText('AxelIA est une IA et peut faire des erreurs.')).toHaveCount(2);
  });
});
