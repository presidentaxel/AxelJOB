/**
 * Refuse les media queries de largeur qui n'utilisent pas un point de rupture des tokens
 * (tokens.json → layout.breakpoint). AXE-1568.
 *
 * Complément d'une requête : `not all and (max-width: 768px)` plutôt que `min-width: 769px`.
 *
 * Usage: node scripts/lint-css-breakpoints.mjs
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { listCssFiles } from './lint-css-hex.mjs';

const FRONTEND_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function breakpointValues(tokens) {
  return Object.values(tokens.layout.breakpoint).map((t) => t.$value);
}

/** Valeurs en dur (px, em, rem) des @media de largeur qui ne sont pas des points de rupture. */
export function findBadBreakpoints(cssText, allowed) {
  const bad = [];
  for (const m of cssText.matchAll(/@media([^{]*)\{/g)) {
    const prelude = m[1];
    if (!/width/.test(prelude)) continue;
    for (const [value] of prelude.matchAll(/\d+(?:\.\d+)?(?:px|r?em)\b/g)) {
      if (!allowed.includes(value)) bad.push(value);
    }
  }
  return bad;
}

async function main() {
  const tokens = JSON.parse(await readFile(join(FRONTEND_ROOT, 'src/design/tokens.json'), 'utf8'));
  const allowed = breakpointValues(tokens);
  const paths = [
    ...(await listCssFiles(join(FRONTEND_ROOT, 'src'))),
    ...(await listCssFiles(join(FRONTEND_ROOT, 'public'))),
  ];
  const errors = [];
  for (const full of paths) {
    const bad = findBadBreakpoints(await readFile(full, 'utf8'), allowed);
    if (bad.length > 0) {
      const rel = relative(FRONTEND_ROOT, full).split('\\').join('/');
      errors.push(`${rel}: @media hors tokens (${[...new Set(bad)].join(', ')})`);
    }
  }
  if (errors.length > 0) {
    process.stderr.write(
      `lint-css-breakpoints: ${errors.length} fichier(s). Points de rupture autorisés : ${allowed.join(', ')}\n${errors.join('\n')}\n`,
    );
    process.exit(1);
  }
  process.stdout.write(`lint-css-breakpoints: OK (${paths.length} css, ${allowed.join(', ')})\n`);
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  main().catch((err) => {
    process.stderr.write(`${err.stack || err}\n`);
    process.exit(1);
  });
}
