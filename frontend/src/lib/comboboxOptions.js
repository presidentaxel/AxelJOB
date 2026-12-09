/**
 * Options d'une liste avec recherche (ui/Combobox) : celles par défaut, puis les valeurs
 * que la personne a déjà saisies (sans doublon, casse ignorée, triées).
 * @param {string[]} defaults
 * @param {Iterable<unknown>} used
 * @returns {string[]}
 */
export function withUsedOptions(defaults, used) {
  const seen = new Set(defaults.map((d) => d.toLowerCase()));
  const custom = [];
  for (const raw of used) {
    const value = String(raw || '').trim();
    if (value && !seen.has(value.toLowerCase())) {
      seen.add(value.toLowerCase());
      custom.push(value);
    }
  }
  return [...defaults, ...custom.sort((a, b) => a.localeCompare(b, 'fr'))];
}
