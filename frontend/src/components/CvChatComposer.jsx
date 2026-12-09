import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { analyticsAttrs } from '../lib/analyticsAttrs.js';
import Button from './ui/Button.jsx';

/**
 * Saisie de l'offre. L'état reste ici pour ne pas reconstruire
 * l'aperçu CV (canvas Beta) à chaque touche.
 * Un seul champ (AXE-1303) : vide, une ligne « + · texte · envoyer » ; dès qu'on écrit
 * (ou au focus du texte, pas du +), le texte passe en haut et les boutons sur la ligne du dessous.
 */
const CvChatComposer = forwardRef(function CvChatComposer({
  storageKey = null,
  restoreDraft = false,
  persistDraft = true,
  disabled = false,
  placeholder = '',
  sendBlocked = false,
  onSend,
  onSaveForLater = null,
  attach = null,
}, ref) {
  const inputRef = useRef(null);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);
  const expanded = focused || Boolean(value.trim());

  const resize = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    if (!el.value.trim()) {
      el.style.removeProperty('height');
      return;
    }
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  };

  useImperativeHandle(ref, () => ({
    focus() {
      inputRef.current?.focus();
    },
    setValue(next) {
      setValue(next || '');
      requestAnimationFrame(() => resize(inputRef.current));
    },
    clear() {
      setValue('');
      if (storageKey) {
        try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
      }
      requestAnimationFrame(() => resize(inputRef.current));
    },
  }), [storageKey]);

  useEffect(() => {
    if (!restoreDraft || !storageKey) return undefined;
    try {
      const draft = (localStorage.getItem(storageKey) || '').trim();
      if (draft) {
        setValue((current) => current || draft);
        requestAnimationFrame(() => resize(inputRef.current));
      }
    } catch {
      /* ignore */
    }
    return undefined;
  }, [restoreDraft, storageKey]);

  const persist = (next) => {
    if (!storageKey) return;
    try {
      const trimmed = next.trim();
      if (!trimmed) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, next);
    } catch {
      /* ignore */
    }
  };

  const submit = () => {
    const text = value.trim();
    if (!text || disabled || sendBlocked) return;
    setValue('');
    if (storageKey) {
      try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    }
    requestAnimationFrame(() => resize(inputRef.current));
    onSend(text);
  };

  const saveForLater = async () => {
    const text = value.trim();
    if (!text || disabled || saving) return;
    setSaving(true);
    try {
      if (await onSaveForLater(text)) {
        setValue('');
        persist('');
        requestAnimationFrame(() => resize(inputRef.current));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`cv-chat-composer${expanded ? ' cv-chat-composer--expanded' : ''}${disabled ? ' is-disabled' : ''}`}
      onFocus={(e) => {
        if (e.target === inputRef.current) setFocused(true);
      }}
      onBlur={(e) => {
        // Passer du texte à un bouton de la zone (envoyer, garder) la garde ouverte.
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      {attach ? <div className="cv-chat-composer-attach">{attach}</div> : null}
      <textarea
        ref={inputRef}
        className="cv-chat-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          if (persistDraft) persist(next);
          resize(e.target);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        disabled={disabled}
        {...analyticsAttrs('cv-chat-input-offer', 'chat', 'tertiary', 'input')}
      />
      {onSaveForLater && value.trim() ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="cv-chat-save-later"
          onClick={saveForLater}
          disabled={disabled || saving}
          loading={saving}
          title="Enregistrer l'offre dans Mes candidatures (À postuler), sans adapter le CV"
          {...analyticsAttrs('cv-chat-cta-save-later', 'chat', 'secondary', 'cta')}
        >
          Garder pour plus tard
        </Button>
      ) : null}
      <button
        type="button"
        className="cv-chat-input-send"
        onClick={submit}
        disabled={disabled || sendBlocked || !value.trim()}
        aria-label="Envoyer"
        {...analyticsAttrs('cv-chat-cta-send', 'chat', 'primary', 'cta')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 2L11 13"/><path d="M22 2L15 22L11 13L2 9L22 2Z"/></svg>
      </button>
    </div>
  );
});

export default CvChatComposer;
