/**
 * /app/postule : la fiche candidature propose le CV en Word à côté du PDF,
 * via /api/cv-export (format docx) avec le CV et les options de modèle de la candidature.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const MODAL = fileURLToPath(new URL('../../src/components/ApplicationDetailModal.jsx', import.meta.url));

test('ApplicationDetailModal : bouton Word branché sur /api/cv-export (docx)', async () => {
  const text = await readFile(MODAL, 'utf8');
  assert.match(text, /Télécharger CV Word \(\.docx\)/);
  assert.match(text, /apiPostBlob\('\/api\/cv-export', \{\s*format: 'docx',\s*cv: applicationDetail\.full_cv,/);
  assert.match(text, /template_id: applicationDetail\.template_id/);
  assert.match(text, /template_options: applicationDetail\.template_options/);
  // Même condition que le PDF : sans CV structuré (candidature hors app), pas d'export Word.
  assert.match(text, /onClick=\{handleCvDocx\} disabled=\{!applicationDetail\.full_cv \|\| detailDownloading\}/);
  assert.match(text, /<DocxExportNoticeModal open onConfirm=\{confirmDocxNotice\}/);
});
