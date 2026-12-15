import { useState } from 'react';
import { apiPost } from '../api';
import { formatCguVersion } from '../lib/cguGate.js';
import Button from './ui/Button.jsx';

/**
 * Nouvel accord aux CGU (AXE-1636). Bloque l'app, mais laisse toujours une sortie :
 * se déconnecter, ou aller dans Compte pour résilier l'abonnement ou supprimer le compte.
 */
export default function CguUpdateGate({ status, onAccepted, onOpenAccount, onSignOut }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changes = Array.isArray(status?.changes) ? status.changes : [];

  const accept = async () => {
    setSaving(true);
    setError('');
    try {
      await apiPost('/api/account/cgu', { version: status.version });
      onAccepted();
    } catch (err) {
      setError(err?.message || 'Accord non enregistré. Réessaie.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-mobile-gate" role="dialog" aria-modal="true" aria-labelledby="cgu-gate-title">
      <div className="app-mobile-gate-card">
        <img src="/favicon.svg" alt="" className="app-mobile-gate-logo" width={48} height={48} />
        <h1 id="cgu-gate-title">Nos conditions d’utilisation ont été mises à jour</h1>
        <p className="app-mobile-gate-lead">
          Version du {formatCguVersion(status.version)}. Lis-les, puis donne ton accord pour continuer à utiliser AxeL Job.
        </p>
        {changes.length > 0 && (
          <ul className="app-mobile-gate-lead">
            {changes.map((c) => <li key={c}>{c}</li>)}
          </ul>
        )}
        <p className="app-mobile-gate-lead">
          <a href="/cgu" target="_blank" rel="noopener noreferrer">Lire les CGU</a>
        </p>
        <p className="app-mobile-gate-hint">
          Tu n’es pas d’accord ? Ton abonnement est sans engagement : tu peux le résilier ou supprimer ton compte depuis la page Compte.
        </p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <div className="app-mobile-gate-actions">
          <Button type="button" variant="primary" onClick={accept} loading={saving}>
            J’accepte les CGU
          </Button>
          <Button type="button" variant="secondary" onClick={onOpenAccount}>
            Résilier ou supprimer mon compte
          </Button>
          <Button type="button" variant="tertiary" onClick={onSignOut}>
            Se déconnecter
          </Button>
        </div>
      </div>
    </div>
  );
}
