import '../styles/CvSensitiveDataNotice.css';

/** AXE-1639 : avertissement RGPD (données sensibles) sous l'import de CV et dans le Profil. */
export const CV_SENSITIVE_DATA_NOTICE =
  'Évite d’indiquer ta santé, un handicap, ta religion ou tes opinions politiques ou syndicales, sauf si tu le souhaites vraiment : le contenu de ton CV est envoyé à notre IA pour l’adapter.';

export default function CvSensitiveDataNotice() {
  return <p className="cv-sensitive-notice">{CV_SENSITIVE_DATA_NOTICE}</p>;
}
