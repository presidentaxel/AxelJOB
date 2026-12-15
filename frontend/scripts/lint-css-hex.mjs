/**
 * Refuse les hex dans frontend/src, CSS et JSX.
 *
 * Exception permanente : styles/ds-tokens.generated.css (sortie de tokens.json).
 * Listes d'exceptions, réservées au rendu des CV (AXE-1569) :
 * scripts/css-hex-allowlist.json et scripts/jsx-hex-allowlist.json.
 *
 * Usage: node scripts/lint-css-hex.mjs
 */
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = join(__dirname, '..');
const SRC_ROOT = join(FRONTEND_ROOT, 'src');
const ALLOWLIST_PATH = join(__dirname, 'css-hex-allowlist.json');
const JSX_ALLOWLIST_PATH = join(__dirname, 'jsx-hex-allowlist.json');

export const GENERATED_TOKENS_CSS = 'styles/ds-tokens.generated.css';

/** #rgb #rgba #rrggbb #rrggbbaa — attrape aussi var(--token, #hex). */
export const CSS_HEX_RE =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;

export function findHexMatches(cssText) {
  return [...cssText.matchAll(CSS_HEX_RE)].map((m) => m[0]);
}

export function loadAllowlist(jsonText) {
  const data = JSON.parse(jsonText);
  if (!Array.isArray(data.files)) {
    throw new Error('hex allowlist: missing "files" array');
  }
  return data.files;
}

export async function listFiles(dir = SRC_ROOT, ext = '.css') {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(full, ext));
    } else if (entry.name.endsWith(ext)) {
      files.push(full);
    }
  }
  return files;
}

export const listCssFiles = (dir = SRC_ROOT) => listFiles(dir, '.css');

/**
 * @returns {{
 *   offenders: { file: string, matches: string[] }[],
 *   cleanAllowlist: string[],
 *   missingAllowlist: string[],
 *   generatedOnAllowlist: boolean,
 * }}
 */
export function evaluateHexLint({ files, allowlist, generatedRel = GENERATED_TOKENS_CSS }) {
  const allow = new Set(allowlist);
  const present = new Set(files.map((f) => f.rel));
  const offenders = [];
  const cleanAllowlist = [];

  for (const { rel, text } of files) {
    if (rel === generatedRel) {
      continue;
    }
    const matches = findHexMatches(text);
    if (allow.has(rel)) {
      if (matches.length === 0) {
        cleanAllowlist.push(rel);
      }
      continue;
    }
    if (matches.length > 0) {
      offenders.push({ file: rel, matches: [...new Set(matches)] });
    }
  }

  const missingAllowlist = allowlist.filter(
    (rel) => rel !== generatedRel && !present.has(rel),
  );

  return {
    offenders,
    cleanAllowlist,
    missingAllowlist,
    generatedOnAllowlist: allow.has(generatedRel),
  };
}

async function readSources(ext) {
  const files = [];
  for (const full of await listFiles(SRC_ROOT, ext)) {
    const rel = relative(SRC_ROOT, full).split('\\').join('/');
    files.push({ rel, text: await readFile(full, 'utf8') });
  }
  return files;
}

async function main() {
  const errors = [];
  const summary = [];
  for (const { ext, path, name } of [
    { ext: '.css', path: ALLOWLIST_PATH, name: 'css-hex-allowlist.json' },
    { ext: '.jsx', path: JSX_ALLOWLIST_PATH, name: 'jsx-hex-allowlist.json' },
  ]) {
    const allowlist = loadAllowlist(await readFile(path, 'utf8'));
    const files = await readSources(ext);
    const { offenders, cleanAllowlist, missingAllowlist, generatedOnAllowlist } = evaluateHexLint({
      files,
      allowlist,
    });

    if (generatedOnAllowlist) {
      errors.push(`${GENERATED_TOKENS_CSS} est une exception permanente — le retirer de ${name}`);
    }
    for (const item of offenders) {
      errors.push(
        `${item.file}: hex interdit (${item.matches.join(', ')}). Ajouter un token sémantique, pas un fallback #hex.`,
      );
    }
    if (cleanAllowlist.length > 0) {
      errors.push(`${name} périmée (plus de hex, à retirer) : ${cleanAllowlist.join(', ')}`);
    }
    if (missingAllowlist.length > 0) {
      errors.push(`${name} : fichier introuvable : ${missingAllowlist.join(', ')}`);
    }
    summary.push(`${files.length} ${ext.slice(1)}, exceptions ${allowlist.length}`);
  }

  if (errors.length > 0) {
    process.stderr.write(`lint-css-hex: ${errors.length} problème(s)\n${errors.join('\n')}\n`);
    process.exit(1);
  }

  process.stdout.write(`lint-css-hex: OK (${summary.join(' ; ')}, skip ${GENERATED_TOKENS_CSS})\n`);
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  main().catch((err) => {
    process.stderr.write(`${err.stack || err}\n`);
    process.exit(1);
  });
}
