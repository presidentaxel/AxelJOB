/**
 * Premiers pas, profil et LinkedIn sur téléphone (AXE-1304).
 * Supabase, backend et LinkedIn simulés (mockApp.js, page.route) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, TEMPLATES, USER } from './mockApp.js';

const IMPORTED_CV = {
  prenom: 'Camille',
  nom: 'Martin',
  email: USER.email,
  telephone: '0600000000',
  titre_professionnel: 'Chargée de communication',
  experiences: [
    { poste: 'Chargée de communcation', entreprise: 'Agence Nord', date_debut: '2022', date_fin: '2026' },
    { poste: 'Assistante', entreprise: 'Mairie de Lille', date_debut: '2020', date_fin: '2022' },
  ],
  formations: [{ diplome: 'Master Communication', ecole: 'Université de Lille', annee: '2022' }],
  competences: { techniques: ['Rédaction web'], logiciels: ['Canva'], langues: [], autres: [] },
  template_id: 'minimal',
};
const USAGE = { plan: 'free', adaptations_used: 0, adaptations_limit: 3, adaptations_quota_remaining: 3 };

/** Backend avec un profil gardé en mémoire : GET /api/cv renvoie le dernier PUT. */
async function mockProfileApi(page, initialCv, extra = {}) {
  let saved = initialCv;
  const puts = [];
  const calls = await mockApi(page, {
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/usage': USAGE,
    'GET /api/cv': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) }),
    'PUT /api/cv': (route) => {
      saved = route.request().postDataJSON();
      puts.push(saved);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) });
    },
    ...extra,
  });
  return { calls, puts };
}

async function expectFitsScreen(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.use({ viewport: { width: 360, height: 780 } });

test.beforeEach(async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
});

test('nouvel inscrit : importe son CV, corrige une expérience, ajoute une compétence', async ({ page }) => {
  const { puts } = await mockProfileApi(page, {}, { 'POST /api/cv/import': { cv: IMPORTED_CV } });
  await page.goto('/app/bienvenue');
  await expect(page.getByRole('heading', { name: 'Bienvenue sur AxeL Job' })).toBeVisible();
  await expectFitsScreen(page);

  // Le sélecteur de fichier du téléphone accepte PDF et Word.
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Importer un CV/ }).tap();
  const chooser = await chooserPromise;
  expect(await chooser.element().getAttribute('accept')).toMatch(/\.pdf.*\.docx/);
  await chooser.setFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 e2e') });

  await expect(page.getByRole('heading', { name: 'Ton profil' })).toBeVisible();
  await expectFitsScreen(page);
  await page.getByRole('button', { name: 'On continue' }).tap();
  await page.getByRole('button', { name: /Compléter mon profil/ }).tap();
  await expect(page).toHaveURL(/\/app\/profil/);

  // Identité : libellé au-dessus du champ, bon clavier, 16 px (pas de zoom iOS).
  const phone = page.getByRole('textbox', { name: 'Téléphone' });
  expect(await phone.getAttribute('type')).toBe('tel');
  expect(await page.getByRole('textbox', { name: 'Email' }).getAttribute('type')).toBe('email');
  expect(await phone.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
  const labelBox = await page.locator('.profile-inline-label', { hasText: 'Téléphone' }).boundingBox();
  const phoneBox = await phone.boundingBox();
  expect(phoneBox.y).toBeGreaterThan(labelBox.y + labelBox.height - 1);

  // Corrige le poste, puis remonte la 2e expérience avec la flèche.
  await page.getByRole('button', { name: 'Expériences', exact: true }).tap();
  await expectFitsScreen(page);
  // Un seul défilement, celui de la page : le formulaire n'est pas une petite zone qui défile à part.
  const pane = await page.locator('.profile-form-pane').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
  expect(pane.sh).toBeLessThanOrEqual(pane.ch + 1);
  // L'expérience s'édite en plein écran (AXE-1513).
  await page.getByRole('button', { name: /Chargée de communcation/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'Modifier l’expérience' });
  const poste = sheet.getByRole('textbox', { name: 'Poste' });
  await poste.tap();
  await poste.fill('Chargée de communication');
  await sheet.getByRole('button', { name: 'Retour aux expériences' }).tap();
  await expect(sheet).toBeHidden();
  const monter = page.getByRole('button', { name: 'Monter cette expérience' }).nth(1);
  const box = await monter.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(24); // étroit pour laisser la place au texte, hauteur tactile gardée
  expect(box.height).toBeGreaterThanOrEqual(44);
  await monter.tap();
  await expect(page.locator('.profile-exp-row-title').first()).toHaveText('Assistante');

  // Ajoute une compétence ; pas de poignée de glisser-déposer sur téléphone.
  await page.getByRole('button', { name: 'Compétences', exact: true }).tap();
  await expect(page.locator('.profile-comp-handle').first()).toBeHidden();
  await page.getByRole('button', { name: '+ Ajouter' }).first().tap();
  await page.keyboard.type('Gestion de projet');
  await expectFitsScreen(page);
  // Clavier ouvert : la barre d'actions s'efface (AXE-1513) ; on le ferme avant d'enregistrer.
  await expect(page.locator('.profile-header-actions')).toBeHidden();
  await page.evaluate(() => document.activeElement?.blur());

  await page.getByRole('button', { name: 'Enregistrer' }).tap();
  await expect.poll(() => puts.at(-1)?.competences?.techniques).toEqual(['Rédaction web', 'Gestion de projet']);
  const last = puts.at(-1);
  expect(last.experiences.map((e) => e.poste)).toEqual(['Assistante', 'Chargée de communication']);
});

test('LinkedIn : fenêtre de mise à jour et photo, sur /app/linkedin', async ({ page }) => {
  // Retour de la connexion LinkedIn : jeton fournisseur dans la session, mise à jour demandée.
  await page.addInitScript(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
    const session = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...session, provider_token: 'linkedin-e2e' }));
    localStorage.setItem('linkedin_sync_pending', '1');
  });
  const { calls } = await mockProfileApi(page, IMPORTED_CV, {
    'POST /api/cv/fetch-linkedin': {
      proposed_changes: [{ id: 'titre', field: 'titre_professionnel', label: 'Titre professionnel', current_value: 'Chargée de communication', linkedin_value: 'Responsable communication digitale et événementielle' }],
    },
    'POST /api/cv/apply-linkedin-updates': { ok: true },
  });
  await page.goto('/app/linkedin');
  const dialog = page.getByRole('dialog').filter({ hasText: 'Mise à jour depuis LinkedIn' });
  await expect(dialog).toBeVisible();
  const box = await dialog.locator('.linkedin-sync-modal').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await expectFitsScreen(page);
  await dialog.getByRole('button', { name: /Appliquer 1 changement/ }).tap();
  await expect(dialog).toBeHidden();
  expect(calls).toContain('POST /api/cv/apply-linkedin-updates');

  // Photo : la fenêtre propose l'import LinkedIn et tient dans l'écran.
  await page.locator('.profile-photo-edit-btn').tap();
  const photo = page.getByRole('dialog', { name: 'Modifier la photo' });
  await expect(photo.getByRole('button', { name: 'Importer la photo LinkedIn' })).toBeVisible();
  await expect(photo.getByRole('button', { name: 'Importer depuis mon appareil' })).toBeVisible();
  await expectFitsScreen(page);
});
