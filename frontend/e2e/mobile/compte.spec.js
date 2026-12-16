/**
 * Compte, abonnement et support sur téléphone (AXE-1305).
 * Supabase, backend et Stripe simulés (mockApp.js, page.route) : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES, USER } from './mockApp.js';

const FREE = { plan: 'free', adaptations_used: 1, adaptations_limit: 3, adaptations_quota_remaining: 2 };
const PRO = { plan: 'pro', adaptations_used: 5, adaptations_limit: 999999, stripe_subscription: true, subscription_status: 'active' };
// Pages Stripe simulées (même onglet) : aucune requête vers Stripe.
const STRIPE_CHECKOUT = 'http://checkout.e2e.test/c/session_e2e';
const STRIPE_PORTAL = 'http://billing.e2e.test/p/session_e2e';

const api = (usage) => ({
  'GET /api/cv': PROFILE_CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'GET /api/usage': usage,
});

async function mockStripePages(page) {
  for (const url of [STRIPE_CHECKOUT, STRIPE_PORTAL]) {
    await page.route(url, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Stripe (simulé)</h1>' }));
  }
}

async function expectFitsScreen(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.use({ viewport: { width: 360, height: 780 } });

test.beforeEach(async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await mockStripePages(page);
});

test('passer Pro : paiement Stripe dans le même onglet', async ({ page, context }) => {
  await mockApi(page, { ...api(FREE), 'POST /api/create-checkout-session': { url: STRIPE_CHECKOUT } });
  await page.goto('/app/compte/parametres');
  await expectFitsScreen(page);
  await page.locator('#viewSettings').getByRole('button', { name: 'Passer Pro' }).tap();
  const cta = page.getByRole('button', { name: 'Mensuel - 10 €/mois' });
  const box = await cta.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await page.getByRole('checkbox', { name: /commencer tout de suite/ }).check();
  await cta.tap();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(context.pages()).toHaveLength(1);
});

test('retour de Stripe après paiement : statut Pro à jour', async ({ page }) => {
  // Le webhook Stripe arrive après le retour : /api/usage dit « free » aux premiers appels.
  let usageCalls = 0;
  await mockApi(page, {
    ...api(PRO),
    'GET /api/usage': (route) => {
      usageCalls += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(usageCalls <= 3 ? FREE : PRO) });
    },
  });
  await page.goto('/app?success=pro');
  await expect(page).toHaveURL(/\/app\/cv$/);
  await expect(page.locator('.topbar').getByRole('button', { name: 'Pro' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Gérer mon abonnement/ })).toBeVisible();
});

test('retour de Stripe après annulation du paiement', async ({ page }) => {
  await mockApi(page, api(FREE));
  await page.goto('/app?cancel=checkout');
  await expect(page).toHaveURL(/\/app\/cv$/);
  await expect(page.locator('.topbar')).toContainText('2 restantes');
});

test('gérer l’abonnement : portail Stripe dans le même onglet', async ({ page, context }) => {
  await mockApi(page, { ...api(PRO), 'POST /api/create-portal-session': { url: STRIPE_PORTAL } });
  await page.goto('/app/compte/parametres');
  await page.locator('#viewSettings').getByRole('button', { name: "Gérer l'abonnement" }).tap();
  await expect(page.getByRole('dialog', { name: 'Gérer mon abonnement' })).toBeVisible();
  await page.getByRole('button', { name: 'Accéder au portail' }).tap();
  await expect(page).toHaveURL(STRIPE_PORTAL);
  expect(context.pages()).toHaveLength(1);
});

test('envoyer un message au support au clavier', async ({ page }) => {
  const calls = await mockApi(page, { ...api(FREE), 'POST /api/support-ticket': { ok: true, email: USER.email } });
  await page.goto('/app/compte/support');
  await expectFitsScreen(page);
  const subject = page.getByLabel('Sujet');
  // 16 px : pas de zoom automatique d'iOS quand le champ prend le focus.
  expect(await subject.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
  await subject.tap();
  await page.keyboard.type('Export PDF');
  await page.getByLabel('Message').tap();
  await page.keyboard.type('Le bouton ne répond pas sur mon téléphone.');
  await page.getByRole('button', { name: 'Envoyer le ticket' }).tap();
  await expect(page.getByRole('status')).toContainText(USER.email);
  expect(calls).toContain('POST /api/support-ticket');
});

test('code partenaire saisi depuis l’onglet Compte', async ({ page }) => {
  let redeemed = false;
  const calls = await mockApi(page, {
    ...api(FREE),
    'GET /api/usage': (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(redeemed ? { ...FREE, adaptations_limit: 8, adaptations_quota_remaining: 7 } : FREE),
    }),
    'POST /api/promo/redeem': (route) => {
      redeemed = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ message: 'Code BDE_E2E appliqué : 5 adaptations offertes.', bonus_added: true }) });
    },
  });
  await page.goto('/app/compte/parametres');
  const input = page.getByRole('textbox', { name: 'Code partenaire ou concours' });
  expect(await input.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
  await input.tap();
  await page.keyboard.type('BDE_E2E');
  const valider = page.getByRole('button', { name: 'Valider' });
  expect((await valider.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await valider.tap();
  await expect(page.getByRole('status').filter({ hasText: '5 adaptations offertes' })).toBeVisible();
  await expect(page.locator('.topbar')).toContainText('7 restantes');
  await expectFitsScreen(page);
  expect(calls).toContain('POST /api/promo/redeem');
});

test('Paramètres : ni titre en double ni sommaire, le titre reste pour les lecteurs d’écran', async ({ page }) => {
  await mockApi(page, api(FREE));
  await page.goto('/app/compte/parametres');
  await expect(page.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeAttached();
  await expect(page.locator('.view-settings > .page-header .page-subtitle')).not.toBeInViewport();
  await expect(page.locator('.settings-rail')).toBeHidden();
});

test('renoncer au contrat : confirmation de l’app, Échap annule, focus sur Annuler (AXE-1564)', async ({ page }) => {
  const withdrawalUntil = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  const calls = await mockApi(page, {
    ...api({ ...PRO, stripe_subscription: { status: 'active', withdrawal_until: withdrawalUntil } }),
    'POST /api/withdraw-subscription': { refund_label: '8,00 €' },
  });
  page.on('dialog', (d) => { throw new Error(`Boîte native inattendue : ${d.message()}`); });
  await page.goto('/app/compte/parametres');
  const open = () => page.getByRole('button', { name: 'Renoncer au contrat ici' }).tap();
  await open();
  const dialog = page.getByRole('dialog', { name: 'Renoncer au contrat Pro ?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(calls).not.toContain('POST /api/withdraw-subscription');
  await open();
  await dialog.getByRole('button', { name: 'Renoncer au contrat' }).tap();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('status')).toContainText('Rétractation enregistrée');
  expect(calls).toContain('POST /api/withdraw-subscription');
});
