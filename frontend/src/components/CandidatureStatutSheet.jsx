import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { HiCheck } from 'react-icons/hi2';
import Button from './ui/Button.jsx';
import { STATUT_LABELS } from '../constants';

/**
 * Feuille du bas (téléphone, AXE-1512) : choisir le statut d'une candidature au doigt,
 * l'ouvrir ou l'archiver. Un appui sur un statut l'enregistre et ferme la feuille.
 */
export default function CandidatureStatutSheet({ titre, value, onSelect, onView, onArchive, onClose }) {
  const titleId = useId();
  const sheetRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    sheetRef.current?.querySelector('[aria-checked="true"]')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  const run = (fn) => () => {
    onClose();
    fn?.();
  };

  return createPortal(
    <div className="candidature-sheet-overlay" onClick={onClose}>
      <div
        ref={sheetRef}
        className="candidature-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="candidature-sheet-handle" aria-hidden="true" />
        <h2 className="candidature-sheet-title" id={titleId}>{titre}</h2>
        <div className="candidature-sheet-options" role="radiogroup" aria-label="Statut">
          {Object.entries(STATUT_LABELS).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === value}
              className="candidature-sheet-option"
              onClick={run(k === value ? null : () => onSelect(k))}
            >
              <span>{label}</span>
              {k === value ? <HiCheck aria-hidden="true" className="candidature-sheet-check" /> : null}
            </button>
          ))}
        </div>
        <div className="candidature-sheet-actions">
          {onView ? <Button type="button" variant="secondary" onClick={run(onView)}>Voir le détail</Button> : null}
          {onArchive ? <Button type="button" variant="ghost" onClick={run(onArchive)}>Archiver</Button> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
