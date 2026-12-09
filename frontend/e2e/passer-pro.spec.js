/** Écran « Passer en Pro » sur ordinateur (AXE-1509). */
import { test, expect } from '@playwright/test';
import { setup, expectFullScreen, sendOffer, QUOTA_EXHAUSTED, STRIPE_CHECKOUT, FREE } from './mobile/passerPro.shared.js';

test('bouton Passer Pro de la barre du haut : plein écran, Échap ferme', async ({ page }) => {
  await setup(page);
  await page.goto('/app/cv');
  await page.locator('.topbar').getByRole('button', { name: 'Passer Pro' }).click();
  const screen = await expectFullScreen(page);
  await page.keyboard.press('Escape');
  await expect(screen).toBeHidden();
});

test('quota épuisé : payer au trimestre mène au checkout simulé', async ({ page, context }) => {
  const { checkout, stripeRequests } = await setup(page, { usage: { ...FREE, pro_quarterly_available: true }, overrides: QUOTA_EXHAUSTED });
  await sendOffer(page);
  const screen = await expectFullScreen(page);
  await screen.getByRole('button', { name: 'Trimestriel - 25 € / 3 mois' }).click();
  await expect(page).toHaveURL(STRIPE_CHECKOUT);
  expect(context.pages()).toHaveLength(1);
  expect(checkout).toEqual([{ period: 'quarterly' }]);
  expect(stripeRequests).toEqual([]);
});
