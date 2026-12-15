import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findFontSizeMatches, evaluateFontSizeLint } from '../../scripts/lint-css-font-size.mjs';
import { GENERATED_TOKENS_CSS, loadAllowlist } from '../../scripts/lint-css-hex.mjs';

const FRONTEND_ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('findFontSizeMatches refuse px, rem et le fallback, accepte tokens, em et pt', () => {
  const css = `
    .a { font-size: 11px; }
    .b { font-size: 0.75rem !important; }
    .c { font-size: var(--ds-font-size-label-sm, 0.75rem); }
    .d { font-size: clamp(2rem, 4vw, var(--ds-font-size-display-md)); }
    .e { font-size: var(--ds-font-size-caption); }
    .f { font-size: clamp(var(--ds-font-size-heading-lg), var(--ds-font-size-body-lg) + 3.2vw, var(--ds-font-size-display-md)); }
    .g { font-size: 0.9em; }
    .h { font-size: 9pt !important; }
    .i { --cv-font-size: 10px; }
  `;
  assert.deepEqual(findFontSizeMatches(css), [
    '11px',
    '0.75rem !important',
    'var(--ds-font-size-label-sm, 0.75rem)',
    'clamp(2rem, 4vw, var(--ds-font-size-display-md))',
  ]);
});

test('evaluateFontSizeLint : exceptions périmées et introuvables', () => {
  const { offenders, cleanAllowlist, missingAllowlist } = evaluateFontSizeLint({
    files: [
      { rel: GENERATED_TOKENS_CSS, text: 'font-size: 12px;' },
      { rel: 'styles/a.css', text: 'font-size: 12px;' },
      { rel: 'styles/b.css', text: 'font-size: 12px;' },
      { rel: 'styles/clean.css', text: 'font-size: var(--ds-font-size-caption);' },
    ],
    allowlist: ['styles/b.css', 'styles/clean.css', 'styles/gone.css'],
  });
  assert.deepEqual(offenders, [{ file: 'styles/a.css', matches: ['12px'] }]);
  assert.deepEqual(cleanAllowlist, ['styles/clean.css']);
  assert.deepEqual(missingAllowlist, ['styles/gone.css']);
});

test('la liste d’exceptions réelle est vide (elle ne peut que rétrécir)', async () => {
  const files = loadAllowlist(
    await readFile(path.join(FRONTEND_ROOT, 'scripts/css-font-size-allowlist.json'), 'utf8'),
  );
  assert.deepEqual(files, []);
});
