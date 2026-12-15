/**
 * Session analytics navigateur + first-touch attribution (UTM / referrer).
 * Aligné avec le header X-Analytics-Session-Id envoyé par api.js.
 */

const SESSION_KEY = 'cv_bot_analytics_session_v1';
const ATTRIB_KEY = 'cv_bot_first_touch_v1';
export const ANALYTICS_SESSION_HEADER = 'X-Analytics-Session-Id';

function randomSessionSuffix() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function newSessionId() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* crypto unavailable */
  }
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      return `sess_${Date.now().toString(36)}_${randomSessionSuffix()}`;
    }
  } catch {
    /* getRandomValues unavailable */
  }
  return `sess_${Date.now().toString(36)}_fallback`;
}

// Durée de vie max d'un traceur de mesure d'audience (CNIL) : 13 mois, sans prolongation.
export const TRACKER_MAX_AGE_MS = 395 * 24 * 60 * 60 * 1000;
const VISITOR_KEY = 'cv_bot_audience_visitor_v1';
export const OPT_OUT_KEY = 'cv_bot_analytics_opt_out_v1';

/** Identifiant stocké avec sa date de création ; recréé après 13 mois (ancien format : recréé). */
function getOrCreateStoredId(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      stored
      && typeof stored.id === 'string'
      && stored.id.length >= 8
      && stored.id.length <= 128
      && Date.now() - stored.t < TRACKER_MAX_AGE_MS
    ) {
      return stored.id;
    }
  } catch {
    /* ancien format ou JSON invalide : on recrée */
  }
  const id = newSessionId();
  try {
    localStorage.setItem(key, JSON.stringify({ id, t: Date.now() }));
  } catch {
    /* storage indisponible */
  }
  return id;
}

/** UUID navigateur de l'app (événements liés au compte), 13 mois max. */
export function getOrCreateAnalyticsSessionId() {
  return getOrCreateStoredId(SESSION_KEY);
}

/** Identifiant de visiteur dédié à la mesure d'audience, jamais relié au compte (AXE-1539). */
export function getOrCreateAudienceVisitorId() {
  return getOrCreateStoredId(VISITOR_KEY);
}

/** Opposition à la mesure d'audience sur ce navigateur (Paramètres > Confidentialité). */
export function isAnalyticsOptedOut() {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/** S'opposer efface aussi les identifiants déjà posés. */
export function setAnalyticsOptOut(optOut) {
  try {
    if (optOut) {
      localStorage.setItem(OPT_OUT_KEY, '1');
      [SESSION_KEY, VISITOR_KEY, ATTRIB_KEY].forEach((k) => localStorage.removeItem(k));
    } else {
      localStorage.removeItem(OPT_OUT_KEY);
    }
  } catch {
    /* storage indisponible */
  }
}

function parseUtmFromSearch(search) {
  const params = new URLSearchParams(search || '');
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  const out = {};
  for (const k of keys) {
    const v = (params.get(k) || '').trim();
    if (v) out[k.replace('utm_', '')] = v.slice(0, 200);
  }
  // Code partenaire (BDE) supporte plusieurs aliases de lien.
  const partnerRaw = (
    params.get('partner_code')
    || params.get('bde_code')
    || params.get('bde')
    || params.get('partner')
    || params.get('ref')
    || ''
  ).trim();
  if (partnerRaw) out.partner_code = partnerRaw.slice(0, 32);
  return out;
}

function referrerHost() {
  try {
    if (typeof document === 'undefined' || !document.referrer) return null;
    const u = new URL(document.referrer);
    return (u.hostname || '').slice(0, 200) || null;
  } catch {
    return null;
  }
}

/**
 * À appeler une fois au chargement (toutes pages) : fige UTM + referrer de la première visite.
 */
export function ensureAnalyticsFirstTouch() {
  try {
    if (isAnalyticsOptedOut() || localStorage.getItem(ATTRIB_KEY)) return;
    if (typeof window === 'undefined') return;
    const utm = parseUtmFromSearch(window.location.search);
    const refHost = referrerHost();
    const landing_path = (window.location.pathname || '').slice(0, 300);
    if (Object.keys(utm).length === 0 && !refHost) return;
    const payload = {
      ...utm,
      ref_host: refHost,
      landing_path: landing_path || null,
      captured_at: new Date().toISOString(),
    };
    localStorage.setItem(ATTRIB_KEY, JSON.stringify(payload));
  } catch {
    /* storage full or disabled */
  }
}

/** Objet compact pour un seul envoi (ex. premier page_view de la session auth). */
export function getStoredAttribution() {
  try {
    const raw = localStorage.getItem(ATTRIB_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (typeof o !== 'object' || o === null) return null;
    // Traceur de 1er contact : 13 mois max après sa pose (CNIL).
    if (Date.now() - Date.parse(o.captured_at) < TRACKER_MAX_AGE_MS) return o;
    localStorage.removeItem(ATTRIB_KEY);
    return null;
  } catch {
    return null;
  }
}
