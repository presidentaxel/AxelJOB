import { useEffect, useState } from 'react';

/** Seuil téléphone de l'app (AXE-1306), aligné sur les @media (max-width: 768px). */
export const MOBILE_MAX_PX = 768;
const MOBILE_QUERY = `(max-width: ${MOBILE_MAX_PX}px)`;

function matchesMobile() {
  return typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches;
}

/** true si la fenêtre fait au plus 768 px de large ; suit les changements (rotation, redimensionnement). */
export function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(matchesMobile);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return isMobile;
}
