import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SCRIPT = readFileSync(fileURLToPath(new URL('../../public/consent-gtm.js', import.meta.url)), 'utf8');
const KEY = 'axel_job_consent_v1';
const DAY = 24 * 60 * 60 * 1000;

// DOM minimal : juste ce que consent-gtm.js touche.
function stubEl(id) {
  const classes = new Set();
  const handlers = {};
  return {
    id,
    hidden: false,
    checked: false,
    setAttribute() {},
    removeAttribute() {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    addEventListener: (type, fn) => { handlers[type] = fn; },
    click: () => handlers.click(),
  };
}

function run(stored, cookies = '') {
  const store = new Map(stored ? [[KEY, JSON.stringify(stored)]] : []);
  const els = {};
  const inserted = [];
  let reloads = 0;
  const cookieWrites = [];
  const document = {
    get cookie() { return cookies; },
    set cookie(v) { cookieWrites.push(v); },
    readyState: 'complete',
    body: { appendChild: (el) => { els[el.id] = el; } },
    createElement: () => stubEl(''),
    getElementsByTagName: () => [{ parentNode: { insertBefore: (el) => inserted.push(el) } }],
    getElementById: (id) => {
      if (id === 'axel-cookie-banner' || id === 'axel-cookie-settings') return els[id] || null;
      return (els[id] ||= stubEl(id));
    },
    addEventListener() {},
  };
  const window = {
    __AXEL_GTM_ID__: 'GTM-ABC123',
    location: { pathname: '/', hostname: 'job.axelproject.fr', reload: () => { reloads += 1; } },
    dispatchEvent() {},
  };
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  vm.runInNewContext(SCRIPT, { window, document, localStorage, CustomEvent: class {}, Date, JSON });
  const gtmScripts = () => inserted.filter((el) => String(el.src).startsWith('https://www.googletagmanager.com/'));
  return { els, gtmScripts, store, window, cookieWrites, reloads: () => reloads };
}

test('sans choix : aucun script GTM, Consent Mode en denied', () => {
  const r = run(null);
  assert.equal(r.gtmScripts().length, 0);
  const def = r.window.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'default');
  assert.equal(def[2].analytics_storage, 'denied');
});

test('choix stocké « tout refuser » : aucun script GTM', () => {
  const r = run({ v: 1, analytics: false, marketing: false, t: Date.now() });
  assert.equal(r.gtmScripts().length, 0);
});

test('accord stocké : GTM chargé tout de suite, une seule fois', () => {
  const r = run({ v: 1, analytics: true, marketing: false, t: Date.now() });
  assert.equal(r.gtmScripts().length, 1);
});

test('ancien choix stocké avec publicité acceptée : bandeau pas redemandé, aucun script GTM, ad_* restent denied', () => {
  const r = run({ v: 1, analytics: false, marketing: true, t: Date.now() });
  assert.equal(r.gtmScripts().length, 0);
  assert.equal(r.store.has(KEY), true);
  const upd = r.window.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'update');
  assert.equal(JSON.stringify(upd[2]), '{"analytics_storage":"denied"}');
});

test('ancien choix stocké « tout accepter » (avec publicité) : GTM chargé, ad_* jamais accordés', () => {
  const r = run({ v: 1, analytics: true, marketing: true, t: Date.now() });
  assert.equal(r.gtmScripts().length, 1);
  const upd = r.window.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'update');
  assert.equal(JSON.stringify(upd[2]), '{"analytics_storage":"granted"}');
});

test('accord stocké depuis plus de 6 mois : ignoré et effacé', () => {
  const r = run({ v: 1, analytics: true, marketing: true, t: Date.now() - 200 * DAY });
  assert.equal(r.gtmScripts().length, 0);
  assert.equal(r.store.has(KEY), false);
});

test('clic « Tout refuser » : aucun script GTM', () => {
  const r = run(null);
  r.els['axel-cookie-reject'].click();
  assert.equal(r.gtmScripts().length, 0);
});

test('clic « Tout accepter » : GTM chargé à la volée après le consent update', () => {
  const r = run(null);
  r.els['axel-cookie-accept-all'].click();
  assert.equal(r.gtmScripts().length, 1);
  const updateIdx = r.window.dataLayer.findIndex((a) => a[0] === 'consent' && a[1] === 'update');
  const startIdx = r.window.dataLayer.findIndex((a) => a.event === 'gtm.js');
  assert.ok(updateIdx >= 0 && updateIdx < startIdx);
  assert.equal(r.window.dataLayer[updateIdx][2].ad_storage, undefined);
  assert.equal(JSON.parse(r.store.get(KEY)).marketing, undefined);
});

test('bandeau : plus de case « publicité », seulement la mesure d\'audience', () => {
  assert.ok(!SCRIPT.includes('axel-cookie-marketing'));
  assert.ok(!/publicit/i.test(SCRIPT.replace(/^\s*(\/\/|\*).*$/gm, '')));
  assert.ok(SCRIPT.includes('axel-cookie-analytics'));
});

test('retrait du consentement après chargement de GTM : la page se recharge', () => {
  const r = run({ v: 1, analytics: true, marketing: true, t: Date.now() });
  r.els['axel-cookie-reject'].click();
  assert.equal(r.reloads(), 1);
  assert.equal(JSON.parse(r.store.get(KEY)).analytics, false);
});

test('retrait de la mesure d\'audience : cookies _ga effacés sur le domaine et le domaine parent', () => {
  const r = run({ v: 1, analytics: true, marketing: true, t: Date.now() }, '_ga=GA1.1.1; _ga_ABC=GS1.1; _gat=1; sb=x');
  r.els['axel-cookie-reject'].click();
  const expired = (name, dom) => r.cookieWrites.some((w) => w.startsWith(`${name}=;expires=Thu, 01 Jan 1970`) && w.endsWith(dom));
  for (const name of ['_ga', '_ga_ABC']) {
    assert.ok(expired(name, 'path=/'), `${name} sans domaine`);
    assert.ok(expired(name, ';domain=.job.axelproject.fr'), `${name} sur le domaine courant`);
    assert.ok(expired(name, ';domain=.axelproject.fr'), `${name} sur le domaine parent`);
  }
  assert.ok(!r.cookieWrites.some((w) => w.startsWith('_gat=') || w.startsWith('sb=')));
  assert.ok(!r.cookieWrites.some((w) => w.endsWith(';domain=.fr')));
  assert.equal(r.reloads(), 1);
});
