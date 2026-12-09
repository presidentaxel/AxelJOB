/**
 * Simulations pour les tests e2e mobiles (AXE-1306) : rien de réel.
 * - Supabase : session factice dans le localStorage + réponses Auth simulées.
 * - Backend : toutes les requêtes vers E2E_API_URL sont simulées (page.route).
 * Les URL factices sont passées au serveur Vite par playwright.config.js.
 */
import { readFileSync } from 'node:fs';

export const E2E_SUPABASE_URL = 'http://supabase.e2e.test';
export const E2E_API_URL = 'http://api.e2e.test';
const STORAGE_KEY = 'sb-supabase-auth-token';

export const USER = {
  id: '00000000-0000-4000-8000-000000000e2e',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'candidat@e2e.test',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

export function fakeSession() {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
  const accessToken = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: USER.id, email: USER.email, exp, aud: 'authenticated', role: 'authenticated' })}.e2e`;
  return {
    access_token: accessToken,
    refresh_token: 'e2e-refresh',
    token_type: 'bearer',
    expires_in: 3600 * 24,
    expires_at: exp,
    user: USER,
  };
}

export const PROFILE_CV = {
  name: 'Camille Martin',
  title: 'Chargée de communication',
  email: USER.email,
  phone: '0600000000',
  summary: 'Communication digitale et événementielle.',
  experiences: [{ title: 'Chargée de communication', company: 'Agence Nord', dates: '2022 - 2026', bullets: ['Campagnes réseaux sociaux'] }],
  education: [{ degree: 'Master Communication', school: 'Université de Lille', dates: '2020 - 2022' }],
  skills: ['Canva', 'Rédaction web'],
  template_id: 'minimal',
};

/** Vrai modèle « minimal » du dépôt, tel que renvoyé par GET /api/templates. */
export const TEMPLATES = [JSON.parse(readFileSync(new URL('../../../templates/minimal/meta.json', import.meta.url), 'utf8'))];

/** Simule Supabase Auth (session, utilisateur, MFA). */
export async function mockSupabase(page) {
  await page.route(`${E2E_SUPABASE_URL}/**`, async (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/auth/v1/token')) return json(fakeSession());
    if (url.pathname.endsWith('/auth/v1/user')) return json(USER);
    if (url.pathname.endsWith('/auth/v1/factors')) return json([]);
    if (url.pathname.endsWith('/auth/v1/logout')) return route.fulfill({ status: 204, body: '' });
    return json({});
  });
}

/** Session déjà ouverte : écrite dans le localStorage avant le chargement de la page. */
export async function signInWithStoredSession(page) {
  await page.addInitScript(
    ([key, session, uid]) => {
      window.localStorage.setItem(key, JSON.stringify(session));
      // Navigateurs mobiles : pas de sélecteur de fichier natif, téléchargement classique.
      delete window.showSaveFilePicker;
      delete window.showDirectoryPicker;
      // Bandeau cookies déjà répondu (refus) : il couvrirait le bas de l'écran.
      window.localStorage.setItem('axel_job_consent_v1', JSON.stringify({ v: 1, analytics: false, marketing: false, t: Date.now() }));
      // Visite guidée déjà vue : elle masquerait l'écran testé.
      window.localStorage.setItem('cv_bot_tour_done_main', '1');
      window.localStorage.setItem(`cv_bot_tour_done_main_phase1_${uid}`, '1');
      window.localStorage.setItem(`cv_bot_tour_done_main_phase2_${uid}`, '1');
    },
    [STORAGE_KEY, fakeSession(), USER.id],
  );
}

/**
 * Simule le backend. `overrides` : { 'GET /api/usage': body | (route) => … }.
 * Toute requête non prévue reçoit {} (jamais de vrai réseau) et est notée dans `calls`.
 */
export async function mockApi(page, overrides = {}) {
  const calls = [];
  await page.route(`${E2E_API_URL}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const key = `${req.method()} ${url.pathname}`;
    calls.push(`${key}${url.search}`);
    const handler = overrides[key];
    if (typeof handler === 'function') return handler(route);
    const body = handler !== undefined ? handler : {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return calls;
}
