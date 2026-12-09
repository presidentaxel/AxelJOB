/**
 * Écran « Passer en Pro » plein écran (AXE-1509), partagé par les tests ordinateur et téléphone.
 * Supabase, backend et Stripe simulés (mockApp.js) : rien de réel, aucune requête vers Stripe.
 */
import { expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, PROFILE_CV, TEMPLATES } from './mockApp.js';

export const STRIPE_CHECKOUT = 'http://checkout.e2e.test/c/session_pro';
export const FREE = { plan: 'free', adaptations_used: 1, adaptations_limit: 3, adaptations_quota_remaining: 2 };

/** Prépare la session, le backend simulé et note toute requête qui partirait vers Stripe. */
export async function setup(page, { usage = FREE, overrides = {} } = {}) {
  const stripeRequests = [];
  page.on('request', (req) => { if (/stripe\.com/.test(req.url())) stripeRequests.push(req.url()); });
  await page.route(/stripe\.com/, (route) => route.abort());
  await page.route(STRIPE_CHECKOUT, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Stripe (simulé)</h1>' }));
  await mockSupabase(page);
  await signInWithStoredSession(page);
  const checkout = [];
  const calls = await mockApi(page, {
    'GET /api/cv': PROFILE_CV,
    'GET /api/templates': TEMPLATES,
    'GET /api/applications': [],
    'GET /api/usage': usage,
    'POST /api/create-checkout-session': (route) => {
      checkout.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: STRIPE_CHECKOUT }) });
    },
    ...overrides,
  });
  return { calls, checkout, stripeRequests };
}

/** L'écran couvre la fenêtre, le bouton fermer est visible et rien ne déborde. */
export async function expectFullScreen(page) {
  const screen = page.getByRole('dialog', { name: /Décroche plus d’entretiens/ });
  await expect(screen).toBeVisible();
  const vp = page.viewportSize();
  const box = await screen.boundingBox();
  expect(box.x).toBe(0);
  expect(box.width).toBe(vp.width);
  expect(Math.round(box.height)).toBe(vp.height);
  await expect(screen.getByRole('button', { name: 'Fermer' })).toBeInViewport();
  const overflow = await screen.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(pageOverflow).toBeLessThanOrEqual(0);
  return screen;
}

/** Quota épuisé : le plan d'adaptation répond 402. */
export const QUOTA_EXHAUSTED = {
  'POST /api/adapt-plan': (route) => route.fulfill({
    status: 402,
    contentType: 'application/json',
    body: JSON.stringify({ detail: 'Vous avez épuisé vos adaptations gratuites. Passez en Pro pour des adaptations illimitées.' }),
  }),
};

export async function sendOffer(page) {
  await page.goto('/app/cv');
  const annonce = page.getByRole('textbox').last();
  await annonce.fill('Chargé de communication chez Acme. Missions : réseaux sociaux, événements.');
  await annonce.press('Enter');
}
