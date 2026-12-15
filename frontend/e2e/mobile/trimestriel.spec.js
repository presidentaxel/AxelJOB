/**
 * Forfait Pro au trimestre (AXE-1510). Backend et Stripe simulés : rien de réel.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

const STRIPE_CHECKOUT = 'http://checkout.e2e.test/c/session_trimestre';
const FREE = { plan: 'free', adaptations_used: 1, adaptations_limit: 3, adaptations_quota_remaining: 2 };

test.use({ viewport: { width: 360, height: 780 } });

test('page Tarifs : le trimestriel est affiché avec son économie', async ({ page }) => {
  await page.goto('/');
  const pro = page.locator('#tarifs .pricing-card--pro');
  await expect(pro).toContainText('25€ / 3 mois');
  await expect(pro).toContainText('-17');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('passer Pro au trimestre : le choix part au checkout', async ({ page }) => {
  await mockSupabase(page);
  await signInWithStoredSession(page);
  await page.route(STRIPE_CHECKOUT, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Stripe (simulé)</h1>' }));
  let checkoutBody = null;
  await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/usage': { ...FREE, pro_quarterly_available: true },
    'POST /api/create-checkout-session': (route) => {
      checkoutBody = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: STRIPE_CHECKOUT }) });
    },
  });
  await page.goto('/app/compte/parametres');
  await page.locator('#viewSettings').getByRole('button', { name: 'Passer Pro' }).tap();
  // Les deux formules sont dans la fenêtre Pro, sans étape en plus.
  await expect(page.getByRole('button', { name: /Mensuel - 10 €\/mois/ })).toBeVisible();
  await page.getByRole('checkbox', { name: /commencer tout de suite/ }).check();
  await page.getByRole('button', { name: /Trimestriel - 25 € \/ 3 mois/ }).tap();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(checkoutBody).toEqual({ period: 'quarterly', immediate_start: true });
});
