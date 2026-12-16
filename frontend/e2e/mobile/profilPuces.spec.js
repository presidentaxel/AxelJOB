/**
 * Plafond de 5 points par expérience, expliqué dans le Profil, sur téléphone (AXE-1656).
 * Supabase et backend simulés (mockApp.js, page.route) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, TEMPLATES, USER } from './mockApp.js';

const points = (n) => Array.from({ length: n }, (_, k) => `Réalisation numéro ${k + 1}`);
const CV = {
  prenom: 'Camille',
  nom: 'Martin',
  email: USER.email,
  titre_professionnel: 'Chargée de communication',
  experiences: [
    { id: 'exp_1', poste: 'Chargée de communication', entreprise: 'Agence Nord', contexte: 'Agence de 20 personnes', bullet_points: [...points(5), '  '] },
    { id: 'exp_2', poste: 'Assistante', entreprise: 'Mairie Démo', bullet_points: points(7) },
  ],
  formations: [],
  competences: { techniques: [], logiciels: [], langues: [], autres: [] },
  template_id: 'minimal',
};

test.use({ viewport: { width: 360, height: 780 } });

test('5 points : bouton grisé et expliqué ; au-delà, points gardés, marqués et fusionnables', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  let saved = CV;
  await mockApi(page, {
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/usage': { plan: 'free', adaptations_used: 0, adaptations_limit: 3, adaptations_quota_remaining: 3 },
    'GET /api/cv': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) }),
    'PUT /api/cv': (route) => {
      saved = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) });
    },
  });
  await page.goto('/app/profil');
  await page.getByRole('button', { name: 'Expériences', exact: true }).tap();

  await page.getByRole('button', { name: /Chargée de communication/ }).tap();
  let sheet = page.getByRole('dialog', { name: 'Modifier l’expérience' });
  await expect(sheet.getByRole('textbox', { name: 'Contexte' })).toHaveValue('Agence de 20 personnes');
  // Le point vide ne compte pas et n'est pas marqué.
  await expect(sheet.getByText('5 / 5 points')).toBeVisible();
  const add = sheet.getByRole('button', { name: '+ Ajouter un point' });
  await expect(add).toBeDisabled();
  await expect(sheet.getByText(/^5 points maximum : un recruteur lit vite\./)).toBeVisible();
  await expect(sheet.getByText('Pas affiché dans le CV de base')).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  if (process.env.SHOTS_DIR) {
    await sheet.getByText(/^5 points maximum/).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/profil-mobile-5-points.png` });
  }
  await sheet.getByRole('button', { name: 'Retour aux expériences' }).tap();

  await page.getByRole('button', { name: /Assistante/ }).tap();
  sheet = page.getByRole('dialog', { name: 'Modifier l’expérience' });
  await expect(sheet.getByText('7 points, 5 dans le CV de base')).toBeVisible();
  await expect(sheet.getByText('Pas affiché dans le CV de base')).toHaveCount(2);
  await expect(sheet.getByText(/mais l'adaptation peut s'en servir pour une offre\. Si la page déborde, elle garde les plus utiles\.$/)).toBeVisible();
  if (process.env.SHOTS_DIR) {
    await sheet.getByText(/l'adaptation peut s'en servir/).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/profil-mobile-7-points.png` });
  }

  // Remonter le 6e point le fait passer dans le CV de base ; rien n'est supprimé.
  await sheet.getByRole('button', { name: 'Monter ce point' }).nth(5).tap();
  await expect.poll(() => saved.experiences[1].bullet_points).toEqual([
    ...points(4), 'Réalisation numéro 6', 'Réalisation numéro 5', 'Réalisation numéro 7',
  ]);

  // Fusionner le 7e dans le 6e, puis annuler depuis le toast.
  const merge = sheet.getByRole('button', { name: 'Fusionner le point 7 avec le point 6' });
  await merge.tap();
  await expect.poll(() => saved.experiences[1].bullet_points).toEqual([
    ...points(4), 'Réalisation numéro 6', 'Réalisation numéro 5 ; Réalisation numéro 7',
  ]);
  const toast = page.getByRole('status').filter({ hasText: 'Fusionné' });
  await expect(toast).toBeVisible();
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/profil-mobile-fusion-toast.png` });
  await toast.getByRole('button', { name: 'Annuler' }).tap();
  await expect(toast).toBeHidden();
  await expect.poll(() => saved.experiences[1].bullet_points).toEqual([
    ...points(4), 'Réalisation numéro 6', 'Réalisation numéro 5', 'Réalisation numéro 7',
  ]);
});
