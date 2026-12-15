import { useEffect, useRef } from 'react';
import { HiPencil } from 'react-icons/hi2';

function fitLine(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

/**
 * Même ligne soulignée au repos et en saisie. Le crayon place le curseur dans ce champ.
 */
export default function InlineEdit({
  label,
  value,
  onChange,
  placeholder = 'Ajouter',
  type = 'text',
  multiline = false,
  title,
  className = '',
  onEnter,
  onBackspaceEmpty,
  inputProps,
}) {
  const inputRef = useRef(null);
  const shown = (value ?? '').toString();

  useEffect(() => {
    fitLine(inputRef.current);
  }, [shown, multiline]);

  // Mesuré pendant que l'onglet était masqué (hauteur 0) ou avant un changement de largeur :
  // on remesure quand la largeur change, sinon les dernières lignes sont coupées (AXE-1571).
  useEffect(() => {
    const el = inputRef.current;
    if (!multiline || !el || typeof ResizeObserver === 'undefined') return undefined;
    let width = el.offsetWidth;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      // Hors du rappel : changer la hauteur dedans relance l'observateur (erreur « ResizeObserver loop »).
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitLine(el));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [multiline]);
  const focus = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    const len = el.value?.length ?? 0;
    try {
      el.setSelectionRange(len, len);
    } catch {
      /* certains types (email) n’exposent pas la sélection */
    }
  };

  const shared = {
    ...inputProps,
    ref: inputRef,
    className: 'profile-inline-input',
    value: shown,
    placeholder,
    'aria-label': label || placeholder,
    title,
    onChange: (e) => {
      onChange(e.target.value);
      fitLine(e.target);
    },
    // Listes (AXE-1021) : Entrée ajoute une ligne, Retour arrière sur champ vide revient en arrière.
    onKeyDown: (onEnter || onBackspaceEmpty) && !multiline
      ? (e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault();
          onEnter();
        } else if (e.key === 'Backspace' && onBackspaceEmpty && e.currentTarget.value === '') {
          e.preventDefault();
          onBackspaceEmpty();
        }
      }
      : undefined,
  };

  return (
    <div className={`profile-inline${multiline ? ' profile-inline--multi' : ''}${className ? ` ${className}` : ''}`}>
      {label ? <span className="profile-inline-label">{label}</span> : null}
      <div className="profile-inline-line">
        {multiline ? (
          <textarea {...shared} rows={1} onFocus={(e) => fitLine(e.target)} />
        ) : (
          <input {...shared} type={type} />
        )}
        <button
          type="button"
          className="profile-inline-pencil-btn"
          aria-label={label ? `Modifier ${label}` : 'Modifier'}
          title={title}
          onMouseDown={(e) => e.preventDefault()}
          onClick={focus}
        >
          <HiPencil aria-hidden className="profile-inline-pencil" />
        </button>
      </div>
    </div>
  );
}
