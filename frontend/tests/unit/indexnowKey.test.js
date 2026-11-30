/**
 * AXE-1148 : la clé IndexNow servie par le site est celle envoyée par le ping.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const keyFiles = readdirSync(`${ROOT}frontend/public`).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));

test('une seule clé IndexNow, son fichier contient la clé et le ping utilise la même', () => {
  assert.equal(keyFiles.length, 1);
  const key = keyFiles[0].slice(0, -4);
  assert.equal(readFileSync(`${ROOT}frontend/public/${keyFiles[0]}`, 'utf8').trim(), key);
  assert.match(readFileSync(`${ROOT}scripts/indexnow-ping.sh`, 'utf8'), new RegExp(`KEY="${key}"`));
});
