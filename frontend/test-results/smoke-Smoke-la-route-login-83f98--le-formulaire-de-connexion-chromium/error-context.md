# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.js >> Smoke >> la route /login affiche le formulaire de connexion
- Location: e2e/smoke.spec.js:9:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: /AxeL Job/i })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: /AxeL Job/i }) with timeout 5000ms
  - waiting for getByRole('heading', { name: /AxeL Job/i })

```

```yaml
- button "Retour à l'accueil": ← Retour à l'accueil
- img "AxeL Job"
- heading "Connexion" [level=1]
- paragraph: Adapte ton CV à chaque offre en quelques secondes.
- button "Continuer avec Google"
- button "Continuer avec LinkedIn"
- text: ou Email*
- textbox "Email*":
  - /placeholder: toi@email.fr
- text: Mot de passe*
- textbox "Mot de passe*":
  - /placeholder: 6 caractères minimum
- button "Afficher le mot de passe"
- button "Se connecter"
- button "Mot de passe oublié ?"
- button "Pas de compte ? Créer un compte"
- complementary "Pourquoi AxeL Job":
  - heading "Ton CV, adapté à chaque offre." [level=2]:
    - text: Ton CV,
    - emphasis: adapté
    - text: à chaque offre.
  - paragraph: Colle l'annonce, AxeL Job réécrit ton CV avec les bons mots-clés et suit tes candidatures.
  - list:
    - listitem: 3 adaptations de CV offertes
    - listitem: Score ATS sur chaque candidature
    - listitem: Sans carte bancaire
- dialog "Cookies et données personnelles":
  - heading "Cookies et données personnelles" [level=2]
  - paragraph:
    - text: Nous utilisons des cookies strictement nécessaires au service. Avec votre accord, nous mesurons l’audience (Google Analytics via Tag Manager) et, le cas échéant, la publicité. Vous pouvez accepter, refuser ou personnaliser.
    - link "Politique de confidentialité":
      - /url: /confidentialite
  - button "Tout accepter"
  - button "Tout refuser"
  - button "Personnaliser"
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.describe('Smoke', () => {
  4  |   test('la page d’accueil charge et le titre mentionne AxeL Job', async ({ page }) => {
  5  |     await page.goto('/');
  6  |     await expect(page).toHaveTitle(/AxeL Job/i);
  7  |   });
  8  | 
  9  |   test('la route /login affiche le formulaire de connexion', async ({ page }) => {
  10 |     await page.goto('/login');
> 11 |     await expect(page.getByRole('heading', { name: /AxeL Job/i })).toBeVisible();
     |                                                                    ^ Error: expect(locator).toBeVisible() failed
  12 |   });
  13 | 
  14 |   test('parcours adaptation: endpoint adapt mocké joignable', async ({ page }) => {
  15 |     await page.route('**/api/adapt', async (route) => {
  16 |       await route.fulfill({
  17 |         status: 200,
  18 |         contentType: 'application/json',
  19 |         body: JSON.stringify({ ok: true, adaptation_id: 'mock_adapt_1' }),
  20 |       });
  21 |     });
  22 |     await page.goto('/');
  23 |     const status = await page.evaluate(async () => {
  24 |       const r = await fetch('/api/adapt', {
  25 |         method: 'POST',
  26 |         headers: { 'Content-Type': 'application/json' },
  27 |         body: JSON.stringify({ description: 'mock annonce' }),
  28 |       });
  29 |       return r.status;
  30 |     });
  31 |     expect(status).toBe(200);
  32 |   });
  33 | 
  34 |   test('parcours export PDF: endpoint pdf mocké joignable', async ({ page }) => {
  35 |     await page.route('**/api/pdf', async (route) => {
  36 |       await route.fulfill({
  37 |         status: 200,
  38 |         headers: {
  39 |           'Content-Type': 'application/pdf',
  40 |           'Content-Disposition': 'attachment; filename="cv.pdf"',
  41 |           'X-CV-PDF-Engine': 'weasyprint',
  42 |         },
  43 |         body: '%PDF-1.4 mock',
  44 |       });
  45 |     });
  46 |     await page.goto('/');
  47 |     const status = await page.evaluate(async () => {
  48 |       const r = await fetch('/api/pdf', {
  49 |         method: 'POST',
  50 |         headers: { 'Content-Type': 'application/json' },
  51 |         body: JSON.stringify({}),
  52 |       });
  53 |       return r.status;
  54 |     });
  55 |     expect(status).toBe(200);
  56 |   });
  57 | 
  58 |   test('parcours paiement: endpoint checkout mocké joignable', async ({ page }) => {
  59 |     await page.route('**/api/create-checkout-session', async (route) => {
  60 |       await route.fulfill({
  61 |         status: 200,
  62 |         contentType: 'application/json',
  63 |         body: JSON.stringify({ url: 'https://checkout.stripe.test/session_123' }),
  64 |       });
  65 |     });
  66 |     await page.goto('/');
  67 |     const payload = await page.evaluate(async () => {
  68 |       const r = await fetch('/api/create-checkout-session', { method: 'POST' });
  69 |       return r.json();
  70 |     });
  71 |     expect(payload.url).toContain('checkout.stripe.test');
  72 |   });
  73 | 
  74 |   /**
  75 |    * L'onglet Settings (/app/settings) doit être reconnu comme une route
  76 |    * workspace valide : pas de NotFoundPage, et la SPA se charge correctement.
  77 |    * Sans session, le routeur redirige vers /login (comportement attendu).
  78 |    * Ce test garde-fou détecterait notamment un retrait accidentel de la route
  79 |    * dans appRoutes.js (clé `settings`) ou un rename de pathname.
  80 |    */
  81 |   test('la route /app/settings est reconnue par le SPA (pas de 404)', async ({ page }) => {
  82 |     const consoleErrors = [];
  83 |     page.on('pageerror', (err) => consoleErrors.push(String(err)));
  84 |     await page.goto('/app/settings');
  85 |     await expect(page).toHaveTitle(/AxeL Job/i);
  86 |     await expect(page.getByText(/Page introuvable|404/i)).toHaveCount(0);
  87 |     expect(consoleErrors).toEqual([]);
  88 |   });
  89 | });
  90 | 
```