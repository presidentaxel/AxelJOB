/** Mêmes critères que les pastilles « Au moins 1 expérience / formation » de la page Profil. */
export function hasExperience(cv) {
  return (cv?.experiences || []).some((e) => typeof e?.poste === 'string' && e.poste.trim() !== '');
}

export function hasFormation(cv) {
  return (cv?.formations || []).some((f) => typeof f?.diplome === 'string' && f.diplome.trim() !== '');
}

/** Profil minimal rempli : au moins une expérience ou une formation. */
export function hasExperienceOrFormation(cv) {
  return hasExperience(cv) || hasFormation(cv);
}
