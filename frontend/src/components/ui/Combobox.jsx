import { useId, useRef, useState } from 'react';
import { HiCheck, HiChevronDown, HiPlus } from 'react-icons/hi2';
import Input from './Input.jsx';
import '../../styles/ds-combobox.css';

const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Liste avec recherche (design-system) : filtre les options pendant la saisie et accepte
 * une valeur absente de la liste (ligne « Ajouter … »). La valeur est le texte saisi.
 */
export default function Combobox({ value, onChange, options, placeholder = '', maxLength, addLabel = 'Ajouter' }) {
  const listId = useId();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState(null); // null : pas de recherche en cours, liste complète

  const typed = (query ?? '').trim();
  const filtered = query ? options.filter((o) => normalize(o).includes(normalize(query))) : options;
  const canAdd = typed && !options.some((o) => normalize(o) === normalize(typed));
  const items = canAdd ? [...filtered, { add: typed }] : filtered;

  const close = () => {
    setOpen(false);
    setActive(-1);
    setQuery(null);
  };
  const pick = (item) => {
    onChange(typeof item === 'string' ? item : item.add);
    close();
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (items.length ? (i + step + items.length) % items.length : -1));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (items[active]) pick(items[active]);
      else close();
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      close();
    }
  };

  return (
    <div className="ds-combobox">
      <Input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="ds-combobox-input"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          const exact = options.find((o) => o !== value && normalize(o) === normalize(value));
          if (exact) onChange(exact);
          close();
        }}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        tabIndex={-1}
        className={`ds-combobox-toggle${open ? ' is-open' : ''}`}
        aria-label={open ? 'Fermer la liste' : 'Ouvrir la liste'}
        onMouseDown={(e) => {
          e.preventDefault(); // garde le focus dans le champ
          if (open) close();
          else {
            setOpen(true);
            inputRef.current?.focus();
          }
        }}
      >
        <HiChevronDown aria-hidden="true" />
      </button>
      {open && items.length > 0 ? (
        <ul id={listId} role="listbox" className="ds-combobox-list">
          {items.map((item, i) => {
            const isAdd = typeof item !== 'string';
            const selected = !isAdd && normalize(item) === normalize(value);
            return (
              <li
                key={isAdd ? '__add' : item}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={selected}
                className={`ds-combobox-option${i === active ? ' is-active' : ''}${isAdd ? ' is-add' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(item)}
              >
                {isAdd ? (
                  <>
                    <HiPlus aria-hidden="true" />
                    <span>{addLabel} « {item.add} »</span>
                  </>
                ) : (
                  <>
                    <span>{item}</span>
                    {selected ? <HiCheck aria-hidden="true" className="ds-combobox-check" /> : null}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
