import { useState } from 'react';
import Button from './ui/Button.jsx';
import InterviewFields from './InterviewFields.jsx';
import { EMPTY_INTERVIEW, getInterviewStageOptions } from '../lib/interviews.js';
import { formatApplicationDateLabel } from '../lib/applicationDates.js';

/**
 * Historique des entretiens dans le détail d'une candidature (AXE-1317) :
 * ajouter, modifier, supprimer. `onSave(list)` enregistre la liste complète.
 */
export default function ApplicationInterviews({ interviews, applications, onSave }) {
  const list = Array.isArray(interviews) ? interviews : [];
  // null : pas de formulaire ; -1 : ajout ; sinon index modifié.
  const [editIndex, setEditIndex] = useState(null);
  const [draft, setDraft] = useState(EMPTY_INTERVIEW);
  const [saving, setSaving] = useState(false);

  const openForm = (index) => {
    setEditIndex(index);
    setDraft(index >= 0 ? { ...EMPTY_INTERVIEW, ...list[index] } : EMPTY_INTERVIEW);
  };

  const save = async (next) => {
    setSaving(true);
    try {
      await onSave(next);
      setEditIndex(null);
    } finally {
      setSaving(false);
    }
  };

  const submit = () => save(editIndex >= 0 ? list.map((item, i) => (i === editIndex ? draft : item)) : [...list, draft]);

  return (
    <div className="detail-pane detail-interviews">
      {list.length === 0 && editIndex === null ? <p>Aucun entretien enregistré.</p> : null}
      <ul className="detail-interviews-list">
        {list.map((item, index) => (
          <li key={item.id || index} className="detail-interview">
            <div className="detail-interview-head">
              <strong>{item.etape || 'Entretien'}</strong>
              <span className="detail-interview-meta">
                {[item.mode, item.date ? formatApplicationDateLabel(item.date) : ''].filter(Boolean).join(' · ')}
              </span>
            </div>
            {item.ressenti ? <p className="detail-interview-ressenti">{item.ressenti}</p> : null}
            <div className="detail-interview-actions">
              <Button type="button" variant="ghost" size="sm" onClick={() => openForm(index)} disabled={saving}>Modifier</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => save(list.filter((_, i) => i !== index))} disabled={saving}>Supprimer</Button>
            </div>
          </li>
        ))}
      </ul>
      {editIndex === null ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => openForm(-1)}>Ajouter un entretien</Button>
      ) : (
        <div className="detail-interview-form">
          <InterviewFields value={draft} onChange={setDraft} stageOptions={getInterviewStageOptions([...(applications || []), { interviews: list }])} />
          <div className="detail-interview-actions">
            <Button type="button" variant="primary" size="sm" onClick={submit} disabled={saving || !draft.etape.trim()} loading={saving}>Enregistrer</Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditIndex(null)} disabled={saving}>Annuler</Button>
          </div>
        </div>
      )}
    </div>
  );
}
