import Input from './ui/Input.jsx';
import { INTERVIEW_ETAPES, INTERVIEW_MODES } from '../lib/interviews.js';

/** Champs d'un entretien (AXE-1317) : étape (principal), mode, date, ressenti. */
export default function InterviewFields({ value, onChange }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <>
      <label className="input-label">Étape de l’entretien</label>
      <select className="input-field" value={value.etape} onChange={set('etape')}>
        <option value="">- Choisir -</option>
        {INTERVIEW_ETAPES.map((etape) => <option key={etape} value={etape}>{etape}</option>)}
      </select>
      <label className="input-label">Mode (optionnel)</label>
      <select className="input-field" value={value.mode} onChange={set('mode')}>
        <option value="">- Choisir -</option>
        {INTERVIEW_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
      </select>
      <label className="input-label">Date de l’entretien (optionnel)</label>
      <Input type="date" value={value.date} onChange={set('date')} />
      <label className="input-label">Comment s’est passé l’entretien ? (optionnel)</label>
      <textarea className="input-field" value={value.ressenti} onChange={set('ressenti')} rows={3} placeholder="Optionnel" />
    </>
  );
}
