/**
 * Design du Profil sur téléphone (AXE-1513) : rubriques sur une ligne, aperçu à la demande,
 * expérience en plein écran, barre d'actions en bas. Supabase et backend simulés (mockApp.js).
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, TEMPLATES, USER } from './mockApp.js';

const CV = {
  prenom: 'Camille',
  nom: 'Martin',
  email: USER.email,
  titre_professionnel: 'Chargée de communication',
  experiences: [
    { id: 'e1', poste: 'Chargée de communication', entreprise: 'Agence Nord', date_debut: '2022', date_fin: '2026', bullet_points: ['Pilotage des réseaux sociaux'] },
    { id: 'e2', poste: 'Assistante', entreprise: 'Mairie de Lille', date_debut: '2020', date_fin: '2022', bullet_points: [] },
  ],
  formations: [{ id: 'f1', diplome: 'Master Communication', etablissement: 'Université de Lille', date: '2022' }],
  competences: { techniques: ['Rédaction web', 'SEO'], logiciels: ['Canva'], langues: [], autres: [] },
  template_id: 'minimal',
};

async function expectFitsScreen(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.use({ viewport: { width: 360, height: 780 } });

test.beforeEach(async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
});

test('Profil à 360 px : rubriques sur une ligne, aperçu à la demande, expérience en plein écran puis enregistrement', async ({ page }) => {
  const puts = [];
  let saved = CV;
  await mockApi(page, {
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/usage': { plan: 'free', adaptations_used: 0, adaptations_limit: 3, adaptations_quota_remaining: 3 },
    'GET /api/cv': (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) }),
    'PUT /api/cv': (route) => {
      saved = route.request().postDataJSON();
      puts.push(saved);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(saved) });
    },
    'POST /api/render-html': (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
  });
  await page.goto('/app/profil');

  // Rubriques : une seule ligne qui défile, cibles de 44 px, rien ne déborde de l'écran.
  const nav = page.getByRole('navigation', { name: 'Rubriques du profil' });
  const tabs = nav.getByRole('button');
  await expect(tabs.last()).toBeAttached();
  const boxes = await tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1);
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  await expectFitsScreen(page);

  // Aperçu : caché sous le formulaire, ouvert en plein écran à la demande, puis refermé.
  const preview = page.locator('.profile-preview-pane');
  await expect(preview).toBeHidden();
  const actions = page.locator('.profile-header-actions');
  const bar = await actions.boundingBox();
  const tabbar = await page.locator('.app-tabbar').boundingBox();
  expect(bar.y + bar.height).toBeLessThanOrEqual(tabbar.y + 1);
  await actions.getByRole('button', { name: 'Aperçu' }).tap();
  await expect(preview).toBeVisible();
  expect(await preview.boundingBox()).toEqual({ x: 0, y: 0, width: 360, height: 780 });
  await expect(preview.frameLocator('iframe').getByRole('heading', { name: 'Camille Martin' })).toBeVisible();
  await expectFitsScreen(page);
  // Le choix du modèle s'ouvre par-dessus l'aperçu plein écran.
  await preview.getByRole('button', { name: /Minimal/ }).first().tap();
  const picker = page.getByRole('dialog', { name: 'Choisir un template' });
  await expect(picker).toBeVisible();
  const pb = await picker.boundingBox();
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role="dialog"]'), [pb.x + pb.width / 2, pb.y + pb.height / 2])).toBe(true);
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await page.getByRole('button', { name: 'Fermer l’aperçu' }).tap();
  await expect(preview).toBeHidden();

  // Expérience : la ligne ouvre l'édition en plein écran ; on y corrige et on enregistre.
  await nav.getByRole('button', { name: 'Expériences', exact: true }).tap();
  await expectFitsScreen(page);
  await page.getByRole('button', { name: /Assistante/ }).tap();
  const sheet = page.getByRole('dialog', { name: 'Modifier l’expérience' });
  await expect(sheet).toBeVisible();
  expect(await sheet.boundingBox()).toEqual({ x: 0, y: 0, width: 360, height: 780 });
  const poste = sheet.getByRole('textbox', { name: 'Poste' });
  await poste.tap();
  await poste.fill('Assistante communication');
  await expectFitsScreen(page);
  // Pas de bouton Enregistrer : Retour envoie la modification tout de suite.
  await expect(sheet.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Retour aux expériences' }).tap();
  await expect.poll(() => puts.at(-1)?.experiences?.[1]?.poste).toBe('Assistante communication');
  await expect(sheet).toBeHidden();

  // Ordre modifiable au doigt (expériences et compétences), rien n'est perdu à l'enregistrement.
  await page.getByRole('button', { name: 'Monter cette expérience' }).nth(1).tap();
  await nav.getByRole('button', { name: 'Compétences', exact: true }).tap();
  await expectFitsScreen(page);
  await page.getByRole('button', { name: 'Monter cette compétence' }).nth(1).tap();
  // Enregistrement automatique : pas de bouton, l'état s'affiche dans la barre (AXE-1562).
  await expect(actions.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  await expect.poll(() => puts.at(-1)?.competences?.techniques).toEqual(['SEO', 'Rédaction web']);
  const last = puts.at(-1);
  expect(last.experiences.map((e) => e.poste)).toEqual(['Assistante communication', 'Chargée de communication']);
  expect(last.experiences[1].bullet_points).toEqual(['Pilotage des réseaux sociaux']);
  expect(last.formations[0].diplome).toBe('Master Communication');
  expect(last.competences.logiciels).toEqual(['Canva']);
  await expect(actions.getByRole('status')).toHaveText('Enregistré');
});
