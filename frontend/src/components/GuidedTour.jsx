import { useState, useEffect, useRef, useCallback } from 'react';
import { measureSpotlight, sameSpotlight } from '../lib/spotlight.js';

const TOUR_STORAGE_KEY = 'cv_bot_tour_done';
const MARGIN = 12;
const TOOLTIP_W = 320;

function tooltipWidthPx() {
  return Math.min(TOOLTIP_W, window.innerWidth - 2 * MARGIN);
}

/** Centre sous / au-dessus de la zone cible, en restant dans le viewport. */
function clampLeftCenteredUnder(elRect) {
  const vw = window.innerWidth;
  const tw = tooltipWidthPx();
  const ideal = elRect.left + elRect.width / 2 - tw / 2;
  return Math.max(MARGIN, Math.min(ideal, vw - tw - MARGIN));
}

export default function GuidedTour({
  steps,
  onComplete,
  onStepChange,
  tourKey = 'main',
  /** Si false, pas d’ouverture automatique après délai (tours déclenchés par le parent). */
  enableAutoOpen = true,
  /** Délai avant d’afficher le tour (ms), ex. 0 dès l’arrivée sur la page CV. */
  autoOpenDelayMs = 800,
  /** Incrémenter pour ouvrir le tour (une fois le tour pas encore terminé dans localStorage). */
  openTrigger = 0,
  /** Une autre fenêtre est ouverte (ex. Passer en Pro) : le tour attend qu'elle se ferme. */
  paused = false,
}) {
  const [currentStep, setCurrentStep] = useState(0);
  const [visible, setVisible] = useState(false);
  const [spotlightRect, setSpotlightRect] = useState(null);
  const [tipHeight, setTipHeight] = useState(200);
  const [otherWindowOpen, setOtherWindowOpen] = useState(false);
  const tooltipRef = useRef(null);
  const prevOpenTriggerRef = useRef(0);

  useEffect(() => {
    if (!enableAutoOpen) return;
    const done = localStorage.getItem(TOUR_STORAGE_KEY + '_' + tourKey);
    if (done) return;
    const timer = setTimeout(() => setVisible(true), Math.max(0, autoOpenDelayMs));
    return () => clearTimeout(timer);
  }, [tourKey, enableAutoOpen, autoOpenDelayMs]);

  useEffect(() => {
    if (enableAutoOpen) return;
    if (!openTrigger || openTrigger <= prevOpenTriggerRef.current) return;
    prevOpenTriggerRef.current = openTrigger;
    try {
      const done = localStorage.getItem(TOUR_STORAGE_KEY + '_' + tourKey);
      if (done) return;
    } catch (_) {
      return;
    }
    setCurrentStep(0);
    setVisible(true);
  }, [openTrigger, tourKey, enableAutoOpen]);

  // Une autre fenêtre est ouverte (Personnaliser, Modèle, export, première offre…) : le tour attend.
  useEffect(() => {
    if (!visible) return undefined;
    // Les <dialog> fermés restent dans la page : seule une fenêtre affichée compte.
    const check = () => setOtherWindowOpen(
      Array.from(document.querySelectorAll('[aria-modal="true"]')).some((el) => el.getClientRects().length > 0),
    );
    check();
    const t = setInterval(check, 250);
    return () => clearInterval(t);
  }, [visible]);
  const waiting = paused || otherWindowOpen;

  const updateSpotlight = useCallback(() => {
    if (!visible || currentStep >= steps.length) return;
    const next = measureSpotlight(steps[currentStep].selector);
    setSpotlightRect((prev) => (sameSpotlight(prev, next) ? prev : next));
    // Hauteur réelle de la bulle : sert à la placer sans cacher la cible sur téléphone.
    const h = tooltipRef.current?.offsetHeight;
    if (h) setTipHeight(h);
  }, [visible, currentStep, steps]);

  // Nouvelle étape : on amène la cible à l'écran (une fois, pas à chaque mesure).
  useEffect(() => {
    if (!visible || waiting || currentStep >= steps.length) return undefined;
    const t = setTimeout(() => {
      measureSpotlight(steps[currentStep].selector)?.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    return () => clearTimeout(t);
  }, [visible, waiting, currentStep, steps]);

  useEffect(() => {
    if (!visible || waiting) return undefined;
    updateSpotlight();
    // La page bouge sans événement (chargement des données, aperçu qui s'ouvre, polices) : on suit la cible.
    const follow = setInterval(updateSpotlight, 250);
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);
    return () => {
      clearInterval(follow);
      window.removeEventListener('resize', updateSpotlight);
      window.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [visible, waiting, updateSpotlight]);

  useEffect(() => {
    if (!visible || paused) {
      onStepChange?.(null, -1);
      return;
    }
    if (currentStep >= steps.length) return;
    onStepChange?.(steps[currentStep], currentStep);
  }, [visible, paused, currentStep, steps, onStepChange]);

  const finish = useCallback(() => {
    setVisible(false);
    localStorage.setItem(TOUR_STORAGE_KEY + '_' + tourKey, '1');
    onComplete?.();
  }, [tourKey, onComplete]);

  const next = () => {
    if (currentStep + 1 >= steps.length) { finish(); return; }
    setCurrentStep(currentStep + 1);
  };

  if (!visible || waiting || currentStep >= steps.length) return null;

  const step = steps[currentStep];
  let pos = step.position || 'bottom';
  // Téléphone : pas de place à gauche ou à droite. La bulle va du côté demandé s'il y a la place,
  // sinon de l'autre côté, sinon en bas de l'écran : elle ne recouvre jamais la cible.
  if (spotlightRect && window.innerWidth <= 768) {
    const { top, height } = spotlightRect;
    const room = tipHeight + 2 * MARGIN;
    const below = window.innerHeight - (top + height) >= room;
    const above = top >= room;
    if (pos === 'top' && above) pos = 'top';
    else if (below) pos = 'bottom';
    else if (above) pos = 'top';
    else pos = 'screen-bottom';
  }

  let tooltipStyle = {};
  if (spotlightRect) {
    const { elRect } = spotlightRect;
    const tw = tooltipWidthPx();
    const vh = window.innerHeight;
    const estH = 200;
    const clampTop = (t) => Math.max(MARGIN, Math.min(t, vh - estH - MARGIN));

    if (pos === 'screen-bottom') {
      tooltipStyle = { bottom: MARGIN, left: (window.innerWidth - tw) / 2 };
    } else if (pos === 'bottom') {
      tooltipStyle = { top: elRect.bottom + MARGIN, left: clampLeftCenteredUnder(elRect) };
    } else if (pos === 'top') {
      tooltipStyle = {
        bottom: vh - elRect.top + MARGIN,
        left: clampLeftCenteredUnder(elRect),
      };
    } else if (pos === 'right') {
      let left = elRect.right + MARGIN;
      left = Math.max(MARGIN, Math.min(left, window.innerWidth - tw - MARGIN));
      tooltipStyle = { top: clampTop(elRect.top + elRect.height / 2 - 40), left };
    } else {
      let left = elRect.left - MARGIN - tw;
      left = Math.max(MARGIN, Math.min(left, window.innerWidth - tw - MARGIN));
      tooltipStyle = { top: clampTop(elRect.top + elRect.height / 2 - 40), left };
    }
  }

  return (
    <div className={`guided-tour-overlay${spotlightRect ? ' guided-tour-overlay--spot' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) finish(); }}>
      {spotlightRect && (
        <div
          className="guided-tour-spotlight"
          style={{
            top: spotlightRect.top,
            left: spotlightRect.left,
            width: spotlightRect.width,
            height: spotlightRect.height,
            ...(spotlightRect.radius ? { borderRadius: spotlightRect.radius } : {}),
          }}
        />
      )}
      <div className="guided-tour-tooltip" ref={tooltipRef} style={tooltipStyle}>
        <div className="guided-tour-tooltip-header">
          <span className="guided-tour-step-count">{currentStep + 1}/{steps.length}</span>
          <button className="guided-tour-skip" onClick={finish}>Passer</button>
        </div>
        <h4 className="guided-tour-title">{step.title}</h4>
        <p className="guided-tour-content">{step.content}</p>
        <div className="guided-tour-actions">
          {currentStep > 0 && (
            <button className="guided-tour-btn guided-tour-btn--prev" onClick={() => setCurrentStep(currentStep - 1)}>
              Précédent
            </button>
          )}
          <button className="guided-tour-btn guided-tour-btn--next" onClick={next}>
            {currentStep + 1 >= steps.length ? 'Terminer' : 'Suivant'}
          </button>
        </div>
      </div>
    </div>
  );
}
