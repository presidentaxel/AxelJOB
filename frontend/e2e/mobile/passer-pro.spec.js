/** Écran « Passer en Pro » sur téléphone (AXE-1509), à 360 px. */
import { test, expect } from '@playwright/test';
import { setup, expectFullScreen, sendOffer, QUOTA_EXHAUSTED, STRIPE_CHECKOUT, FREE } from './passerPro.shared.js';

test.use({ viewport: { width: 360, height: 780 } });

test('depuis Paramètres : plein écran, fermer, puis payer au mois', async ({ page, context }) => {
  const { checkout, stripeRequests } = await setup(page);
  await page.goto('/app/compte/parametres');
  await page.locator('#viewSettings').getByRole('button', { name: 'Passer Pro' }).tap();
  const screen = await expectFullScreen(page);
  // Pas de trimestriel tant que le backend ne l'annonce pas.
  await expect(screen.getByRole('button', { name: /Trimestriel/ })).toHaveCount(0);
  await screen.getByRole('button', { name: 'Fermer' }).tap();
  await expect(screen).toBeHidden();

  await page.locator('#viewSettings').getByRole('button', { name: 'Passer Pro' }).tap();
  // Sans la case « commencer tout de suite » (AXE-1634), pas de paiement.
  await page.getByRole('button', { name: 'Mensuel - 10 €/mois' }).tap();
  await expect(page.locator('#upgrade-consent-error')).toBeVisible();
  expect(checkout).toEqual([]);
  await page.getByRole('checkbox', { name: /commencer tout de suite/ }).check();
  await page.getByRole('button', { name: 'Mensuel - 10 €/mois' }).tap();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(context.pages()).toHaveLength(1);
  expect(checkout).toEqual([{ period: 'monthly', immediate_start: true }]);
  expect(stripeRequests).toEqual([]);
});

test('quota épuisé : l’écran s’ouvre et propose le trimestriel', async ({ page }) => {
  const { checkout, stripeRequests } = await setup(page, { usage: { ...FREE, pro_quarterly_available: true }, overrides: QUOTA_EXHAUSTED });
  await sendOffer(page);
  const screen = await expectFullScreen(page);
  await expect(page.getByRole('dialog', { name: 'Colle une première offre' })).toHaveCount(0);
  await screen.getByRole('checkbox', { name: /commencer tout de suite/ }).check();
  await screen.getByRole('button', { name: 'Trimestriel - 25 € / 3 mois' }).tap();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(checkout).toEqual([{ period: 'quarterly', immediate_start: true }]);
  expect(stripeRequests).toEqual([]);
});

test('bouton fixé en bas : visible tout en bas de l’écran, il prend le trimestriel', async ({ page }) => {
  const { checkout } = await setup(page, { usage: { ...FREE, pro_quarterly_available: true } });
  await page.goto('/app/compte/parametres');
  await page.locator('#viewSettings').getByRole('button', { name: 'Passer Pro' }).tap();
  const screen = await expectFullScreen(page);
  await screen.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const sticky = screen.getByRole('button', { name: 'Passer Pro - 25 € / 3 mois' });
  await expect(sticky).toBeInViewport();
  // Liens légaux sous le bouton, ouverts dans un nouvel onglet.
  const cgu = screen.getByRole('link', { name: 'conditions d’utilisation' });
  await expect(cgu).toBeInViewport();
  await expect(cgu).toHaveAttribute('href', '/cgu');
  await expect(cgu).toHaveAttribute('target', '_blank');
  await screen.getByRole('checkbox', { name: /commencer tout de suite/ }).check();
  await sticky.tap();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(checkout).toEqual([{ period: 'quarterly', immediate_start: true }]);
});
