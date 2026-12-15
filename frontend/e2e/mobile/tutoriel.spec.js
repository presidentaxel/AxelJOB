/**
 * Tutoriel guidé pensé pour le téléphone (AXE-1511). Supabase et backend simulés (mockApp.js).
 * Chaque étape met en avant un élément visible, la bulle ne le cache jamais, et la 2e partie
 * (après la première adaptation) attend qu'aucune autre fenêtre ne soit ouverte.
 */
import { test, expect } from '@playwright/test';
import { mockSupabase, signInWithStoredSession, mockApi, TEMPLATES, PROFILE_CV, USER } from './mockApp.js';

// Profil au format de l'app : l'exemple vert de l'étape 2 reprend ces infos.
const CV = {
  ...PROFILE_CV,
  prenom: 'Camille',
  nom: 'Martin',
  titre_professionnel: 'Chargée de communication',
  experiences: [{ poste: 'Chargée de communication', entreprise: 'Agence Nord', bullet_points: ['Campagnes réseaux sociaux'] }],
};

const ADAPT_STREAM = [
  { type: 'started', step_labels: ['Résumé', 'Expériences', 'ATS'] },
  {
    type: 'result',
    data: {
      cv: { ...CV, titre_professionnel: 'Chargée de communication digitale' },
      adaptation_id: 'adapt_e2e',
      rapport: { score_global: 82 },
      rapport_before: { score_global: 61 },
      export_hints: { poste: 'Chargée de communication', entreprise: 'Acme', entreprise_confidence: 1, adaptation_id: 'adapt_e2e' },
    },
  },
].map((m) => JSON.stringify(m)).join('\n') + '\n';

const API = {
  'GET /api/cv': CV,
  'GET /api/templates': TEMPLATES,
  'GET /api/applications': [],
  'POST /api/render-html': (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Camille Martin</h1></body></html>' }),
  'POST /api/adapt-plan': {
    plan_id: 'plan_e2e',
    todo: [{ id: 'rewrite_resume', title: 'Résumé' }],
    assistant_message: "Voici le plan d'adaptation.",
    cv_language: 'fr',
    offer_language: 'fr',
  },
  'POST /api/adapt-run-stream': (route) => route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ADAPT_STREAM }),
};

const PHASE1 = [
  ['Colle une offre d\'emploi', '.cv-chat-composer'],
  ['Ton CV en plein écran', '.tour-cv-excerpt'],
  ['Choisis ton modèle', '.tpl-btn-open-modal'],
  ['Personnalise-le', '.tpl-gear'],
  ['Télécharge ton CV', '.cv-chat-preview .tpl-btn-bar-extra'],
];
const PHASE2 = [
  ['Ton CV adapté est prêt', '.cv-chat-cv-file'],
  ['Suis tes candidatures', '[href="/app/candidatures"]'],
  ['Ton profil de base', '[href="/app/profil"]'],
];

/** Tutoriel à revoir (phase 1 et/ou 2) : les clés posées par signInWithStoredSession sont retirées. */
async function resetTour(page, phases) {
  await page.addInitScript(([uid, ps]) => {
    for (const p of ps) window.localStorage.removeItem(`cv_bot_tour_done_main_phase${p}_${uid}`);
  }, [USER.id, phases]);
}

const intersects = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Étape affichée : cible visible à l'écran, mise en avant qui l'englobe, bulle à côté. */
async function checkStep(page, title, selector, shot) {
  const tip = page.locator('.guided-tour-tooltip');
  await expect(tip.getByRole('heading', { name: title })).toBeVisible();
  const target = page.locator(selector).filter({ visible: true }).first();
  await expect(target).toBeVisible();
  const spot = page.locator('.guided-tour-spotlight');
  // La cible peut défiler ou l'aperçu s'ouvrir : on attend que tout soit en place.
  await expect.poll(async () => {
    const [s, t, b] = [await spot.boundingBox(), await target.boundingBox(), await tip.boundingBox()];
    const vp = page.viewportSize();
    if (!s || !t || !b) return 'en attente';
    if (t.y < 0 || t.y + t.height > vp.height || t.x < 0 || t.x + t.width > vp.width) return 'cible hors écran';
    if (!(s.x <= t.x && s.y <= t.y && s.x + s.width >= t.x + t.width && s.y + s.height >= t.y + t.height)) return 'mise en avant trop petite';
    if (intersects(b, t)) return 'bulle sur la cible';
    if (b.y < 0 || b.y + b.height > vp.height) return 'bulle hors écran';
    return 'ok';
  }, { message: title }).toBe('ok');
  if (shot) await page.screenshot({ path: `test-results/tutoriel-${shot}.png` });
}

for (const [width, height] of [[360, 740], [390, 844]]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height } });

    test.beforeEach(async ({ page }) => {
      await mockSupabase(page);
      await signInWithStoredSession(page);
    });

    test('toutes les étapes du tutoriel téléphone, avant et après la première adaptation', async ({ page }) => {
      await resetTour(page, [1, 2]);
      await mockApi(page, API);
      await page.goto('/app/cv');

      for (const [i, [title, selector]] of PHASE1.entries()) {
        await checkStep(page, title, selector, `${width}-p1-${i + 1}`);
        if (i === 0) {
          // Le champ du chat garde sa forme de pilule.
          const radius = await page.locator('.guided-tour-spotlight').evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
          expect(parseFloat(radius)).toBeGreaterThan(20);
        }
        if (i === 1) {
          // Exemple lisible avec les infos de la personne, pas la page entière réduite.
          const excerpt = page.locator('.tour-cv-excerpt');
          await expect(excerpt).toContainText('Camille Martin');
          await expect(excerpt).toContainText('Agence Nord');
          await expect(excerpt.locator('.tour-cv-changed').first()).toBeVisible();
          expect(parseFloat(await excerpt.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
        }
        if (i > 0) await expect(page.locator('.cv-chat-layout--preview-open')).toHaveCount(1);
        await page.locator('.guided-tour-btn--next').click();
      }
      await expect(page.locator('.guided-tour-tooltip')).toHaveCount(0);
      await expect(page.locator('.cv-chat-layout--preview-open')).toHaveCount(0);
      await expect(page.locator('.tour-cv-excerpt')).toHaveCount(0);

      // Première adaptation : la 2e partie s'ouvre ensuite, sur la bulle du CV dans le chat.
      const annonce = page.getByRole('textbox').last();
      await annonce.fill('Chargé de communication chez Acme. Missions : réseaux sociaux, événements.');
      await annonce.press('Enter');
      await page.getByRole('button', { name: 'Valider et lancer' }).click();
      for (const [i, [title, selector]] of PHASE2.entries()) {
        await checkStep(page, title, selector, `${width}-p2-${i + 1}`);
        await page.locator('.guided-tour-btn--next').click();
      }
      await expect(page.locator('.guided-tour-tooltip')).toHaveCount(0);
    });
  });
}

test.describe('2e partie', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('attend la fin de l’adaptation puis la fermeture d’une autre fenêtre', async ({ page }) => {
    await mockSupabase(page);
    await signInWithStoredSession(page);
    await resetTour(page, [2]);
    let finishAdapt;
    const adaptHeld = new Promise((resolve) => { finishAdapt = resolve; });
    await mockApi(page, {
      ...API,
      'POST /api/adapt-run-stream': async (route) => {
        await adaptHeld;
        await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ADAPT_STREAM });
      },
    });
    await page.goto('/app/cv');
    const annonce = page.getByRole('textbox').last();
    await annonce.fill('Chargé de communication chez Acme. Missions : réseaux sociaux, événements.');
    await annonce.press('Enter');
    await page.getByRole('button', { name: 'Valider et lancer' }).click();
    // Pendant le chargement : pas de tutoriel.
    await expect(page.locator('.cv-chat-plan-progress, .cv-chat-todo-item--running').first()).toBeVisible();
    await expect(page.locator('.guided-tour-tooltip')).toHaveCount(0);

    // Une fenêtre s'ouvre avant la fin de l'adaptation (ex. Personnaliser, Passer en Pro).
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'e2e-window';
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-modal', 'true');
      d.textContent = 'Autre fenêtre';
      document.body.appendChild(d);
    });
    finishAdapt();
    await expect(page.locator('.cv-chat-cv-file')).toBeVisible();
    // Le tutoriel attend la fermeture de la fenêtre.
    await page.waitForTimeout(800);
    await expect(page.locator('.guided-tour-tooltip')).toHaveCount(0);
    await page.evaluate(() => document.getElementById('e2e-window').remove());
    await checkStep(page, 'Ton CV adapté est prêt', '.cv-chat-cv-file');
  });
});
