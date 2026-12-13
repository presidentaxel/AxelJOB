/**
 * Mise à jour du profil depuis LinkedIn : on garde l'intention le temps de la
 * redirection OAuth, puis ProfileView ouvre la fenêtre de mise à jour (AXE-1420).
 */

export const LINKEDIN_SYNC_KEY = 'linkedin_sync_pending';

/** Au-delà, une connexion abandonnée ne doit plus détourner l'écran Bienvenue. */
export const LINKEDIN_PENDING_MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Vrai au retour d'une connexion LinkedIn demandée depuis l'écran Bienvenue :
 * l'URL porte alors le `next` de la redirection (un simple retour arrière ne l'a pas).
 * Un refus côté LinkedIn (`error` dans l'URL) efface l'intention.
 * @param {{ storage: Storage, url?: string, now?: number }} opts
 */
export function isLinkedInSyncReturn({ storage, url = '', now = Date.now() }) {
  const startedAt = Number(storage.getItem(LINKEDIN_SYNC_KEY));
  if (!startedAt) return false;
  if (/[?#&]error(_code|_description)?=/.test(url) || now - startedAt > LINKEDIN_PENDING_MAX_AGE_MS) {
    storage.removeItem(LINKEDIN_SYNC_KEY);
    return false;
  }
  return /[?&]next=(\/|%2F)app(\/|%2F)profil/i.test(url);
}

/**
 * Vrai au retour d'un refus chez LinkedIn : l'intention est effacée, à l'appelant de
 * ramener l'utilisateur (déjà connecté) dans l'app au lieu de la page de connexion.
 * @param {{ storage: Storage, url?: string, now?: number }} opts
 */
export function isLinkedInSyncRefusal({ storage, url = '', now = Date.now() }) {
  const startedAt = Number(storage.getItem(LINKEDIN_SYNC_KEY));
  if (!startedAt || now - startedAt > LINKEDIN_PENDING_MAX_AGE_MS) return false;
  if (!/[?#&]error(_code|_description)?=/.test(url)) return false;
  if (!/[?&]next=(\/|%2F)app(\/|%2F)profil/i.test(url)) return false;
  storage.removeItem(LINKEDIN_SYNC_KEY);
  return true;
}

/**
 * Lance la connexion LinkedIn puis revient sur le profil.
 * @returns {Promise<Error|null>}
 */
export async function startLinkedInOAuth(client, pendingKey) {
  localStorage.setItem(pendingKey, String(Date.now()));
  const { error } = await client.auth.signInWithOAuth({
    provider: 'linkedin_oidc',
    options: { redirectTo: `${window.location.origin}/login?next=/app/profil` },
  });
  if (error) localStorage.removeItem(pendingKey);
  return error || null;
}
