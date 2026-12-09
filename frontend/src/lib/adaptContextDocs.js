export const ADAPT_CONTEXT_MAX_FILES = 3;
export const ADAPT_CONTEXT_MAX_BYTES = 8 * 1024 * 1024;

export function adaptContextFileError(file, existingCount = 0) {
  const name = String(file?.name || '').toLowerCase();
  // Photos (AXE-1303) : lues par l'IA côté serveur. HEIC = format des iPhone.
  const isPhoto = String(file?.type || '').startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/.test(name);
  if (!name.endsWith('.pdf') && !name.endsWith('.docx') && !isPhoto) {
    return 'Formats acceptés : PDF, DOCX ou photo.';
  }
  if (Number(file?.size) > ADAPT_CONTEXT_MAX_BYTES) {
    return '8 Mo maximum par document.';
  }
  if (existingCount >= ADAPT_CONTEXT_MAX_FILES) {
    return '3 documents maximum.';
  }
  return '';
}
