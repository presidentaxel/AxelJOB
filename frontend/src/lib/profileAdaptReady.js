/** Critères « Au moins 1 expérience / formation » de la page Profil, réutilisés pour bloquer l'adaptation (AXE-1723). */
export const hasExperience = (cv) => (cv?.experiences || []).some((e) => String(e?.poste || '').trim());
export const hasFormation = (cv) => (cv?.formations || []).some((f) => String(f?.diplome || '').trim());

/** Profil chargé sans expérience ni formation : l'IA n'a rien à adapter. `null` (pas encore chargé) ne bloque pas. */
export const profileTooEmptyToAdapt = (cv) => !!cv && !hasExperience(cv) && !hasFormation(cv);
