/**
 * Refuse les font-size en px ou en rem dans frontend/src CSS : seulement var(--ds-font-size-*) (AXE-1560).
 *
 * Sans fallback : var(--ds-font-size-x, 0.75rem) est refusé. em, %, inherit et pt restent permis
 * (pt = rendu imprimé des CV, hors interface).
 * Exception permanente : styles/ds-tokens.generated.css (sortie de tokens.json).
 * Liste d'exceptions : scripts/css-font-size-allowlist.json, qui ne peut que rétrécir.
 *
 * Usage: node scripts/lint-css-font-size.mjs
 */
import { readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED_TOKENS_CSS, listCssFiles, loadAllowlist } from './lint-css-hex.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = join(__dirname, '..', 'src');
const ALLOWLIST_PATH = join(__dirname, 'css-font-size-allowlist.json');

const DECL_RE = /(?<![-\w])font-size\s*:\s*([^;}]+)/g;
const TOKEN_RE = /var\(--ds-font-size-[a-z0-9-]+\)/g;
const ABSOLUTE_RE = /\d(?:px|rem)\b/;

export function findFontSizeMatches(cssText) {
  return [...cssText.matchAll(DECL_RE)]
    .map((m) => m[1].trim())
    .filter((value) => ABSOLUTE_RE.test(value.replace(TOKEN_RE, '')));
}

export function evaluateFontSizeLint({ files, allowlist, generatedRel = GENERATED_TOKENS_CSS }) {
  const allow = new Set(allowlist);
  const present = new Set(files.map((f) => f.rel));
  const offenders = [];
  const cleanAllowlist = [];

  for (const { rel, text } of files) {
    if (rel === generatedRel) continue;
    const matches = findFontSizeMatches(text);
    if (allow.has(rel)) {
      if (matches.length === 0) cleanAllowlist.push(rel);
      continue;
    }
    if (matches.length > 0) offenders.push({ file: rel, matches: [...new Set(matches)] });
  }

  const missingAllowlist = allowlist.filter((rel) => !present.has(rel));
  return { offenders, cleanAllowlist, missingAllowlist };
}

async function main() {
  const allowlist = loadAllowlist(await readFile(ALLOWLIST_PATH, 'utf8'));
  const files = [];
  for (const full of await listCssFiles(SRC_ROOT)) {
    const rel = relative(SRC_ROOT, full).split('\\').join('/');
    files.push({ rel, text: await readFile(full, 'utf8') });
  }

  const { offenders, cleanAllowlist, missingAllowlist } = evaluateFontSizeLint({ files, allowlist });
  const errors = offenders.map(
    (item) => `${item.file}: font-size en dur (${item.matches.join(', ')}). Utiliser var(--ds-font-size-*), caption (12 px) au minimum.`,
  );
  if (cleanAllowlist.length > 0) {
    errors.push(`Liste d'exceptions périmée (plus de taille en dur, à retirer) : ${cleanAllowlist.join(', ')}`);
  }
  if (missingAllowlist.length > 0) {
    errors.push(`Liste d'exceptions : fichier introuvable : ${missingAllowlist.join(', ')}`);
  }

  if (errors.length > 0) {
    process.stderr.write(`lint-css-font-size: ${errors.length} problème(s)\n${errors.join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write(`lint-css-font-size: OK (${files.length} css, exceptions ${allowlist.length})\n`);
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  main().catch((err) => {
    process.stderr.write(`${err.stack || err}\n`);
    process.exit(1);
  });
}
