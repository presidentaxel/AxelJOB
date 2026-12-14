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

function run(stored) {
  const store = new Map(stored ? [[KEY, JSON.stringify(stored)]] : []);
  const els = {};
  const inserted = [];
  let reloads = 0;
  const document = {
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
    location: { pathname: '/', reload: () => { reloads += 1; } },
    dispatchEvent() {},
  };
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  vm.runInNewContext(SCRIPT, { window, document, localStorage, CustomEvent: class {}, Date, JSON });
  const gtmScripts = () => inserted.filter((el) => String(el.src).includes('googletagmanager.com'));
  return { els, gtmScripts, store, window, reloads: () => reloads };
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
});

test('retrait du consentement après chargement de GTM : la page se recharge', () => {
  const r = run({ v: 1, analytics: true, marketing: true, t: Date.now() });
  r.els['axel-cookie-reject'].click();
  assert.equal(r.reloads(), 1);
  assert.equal(JSON.parse(r.store.get(KEY)).analytics, false);
});
