import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../src/components/SettingsView.jsx', import.meta.url));

test('Paramètres > Confidentialité propose « Télécharger mes données » (AXE-1548)', async () => {
  const text = await readFile(SRC, 'utf8');
  const privacy = text.slice(text.indexOf('id="settings-privacy-title"'));
  assert.match(privacy, /Télécharger mes données/);
  assert.match(privacy, /<Button[^>]*loading=\{exportLoading\}[^>]*onClick=\{downloadMyData\}/);
  assert.match(privacy, /exportError && <p className="ds-field-error" role="alert">/);
  assert.match(text, /apiDownload\('\/api\/account\/export'/);
  assert.match(text, /finally \{\s*setExportLoading\(false\);/);
});
