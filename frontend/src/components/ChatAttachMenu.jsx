import { useEffect, useId, useRef, useState } from 'react';
import { HiCamera, HiDocumentText, HiPhoto, HiPlus } from 'react-icons/hi2';
import Button from './ui/Button.jsx';

const DOC_ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Bouton « + » du chat (AXE-1303) : Photos et Fichiers, plus Appareil photo sur téléphone.
 * `onPick(files)` reçoit les fichiers choisis ; `canAdd()` peut refuser l'ouverture (plafond atteint).
 */
export default function ChatAttachMenu({ isMobile, disabled, loading, canAdd = () => true, onPick }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const cameraRef = useRef(null);
  const photosRef = useRef(null);
  const filesRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const items = [
    isMobile && { key: 'camera', label: 'Appareil photo', Icon: HiCamera },
    { key: 'photos', label: 'Photos', Icon: HiPhoto },
    { key: 'files', label: 'Fichiers', Icon: HiDocumentText },
  ].filter(Boolean);

  const choose = (key) => {
    setOpen(false);
    ({ camera: cameraRef, photos: photosRef, files: filesRef })[key].current?.click();
  };

  const handleChange = (e) => {
    onPick(e.target.files);
    e.target.value = '';
  };

  return (
    <div className="chat-attach" ref={wrapRef}>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handleChange} />
      <input ref={photosRef} type="file" accept="image/*" multiple hidden onChange={handleChange} />
      <input ref={filesRef} type="file" accept={DOC_ACCEPT} multiple hidden onChange={handleChange} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        iconOnly
        className={`chat-attach-trigger${open ? ' is-open' : ''}`}
        aria-label="Ajouter une photo ou un fichier"
        title="Ajouter une photo ou un fichier"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        loading={loading}
        onClick={() => {
          if (!open && !canAdd()) return;
          setOpen((v) => !v);
        }}
      >
        <HiPlus size={20} aria-hidden="true" />
      </Button>
      {open && (
        <div className="chat-attach-menu" role="menu" id={menuId}>
          {items.map(({ key, label, Icon }) => (
            <button key={key} type="button" role="menuitem" className="chat-attach-item" onClick={() => choose(key)}>
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
