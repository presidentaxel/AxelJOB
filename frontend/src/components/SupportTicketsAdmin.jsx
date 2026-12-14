import { useState } from 'react';
import { apiGet } from '../api';
import Button from './ui/Button.jsx';

const REASONS = { trop_cher: 'Trop cher', pas_utile: 'Pas utile', autre: 'Autre' };

function formatWhen(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Tickets support et retours de résiliation (AXE-1546). Admins seulement.
 * Le texte reste en base : l'e-mail de notification ne contient qu'un lien vers cet écran.
 */
export default function SupportTicketsAdmin() {
  const [tickets, setTickets] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const data = await apiGet('/api/admin/support-tickets');
      setTickets(data?.tickets || []);
    } catch (err) {
      setError(err?.message || 'Impossible de charger les tickets.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="support-form-block">
      <h2 className="ds-heading-sm">Tickets reçus</h2>
      <p className="ds-body-md support-form-lead">
        Tickets et retours de résiliation des 12 derniers mois.
      </p>
      <Button type="button" variant="secondary" size="sm" onClick={load} disabled={loading} loading={loading}>
        {tickets ? 'Actualiser' : 'Afficher les tickets'}
      </Button>
      {error && <p className="ds-field-error" role="alert">{error}</p>}
      {tickets && (
        <div className="monitoring-table-wrap">
          <table className="monitoring-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Date</th>
                <th>Compte</th>
                <th>Type</th>
                <th>Contenu</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 && (
                <tr>
                  <td colSpan={5}>Aucun ticket.</td>
                </tr>
              )}
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{formatWhen(t.created_at)}</td>
                  <td>{t.email || 'Compte supprimé'}</td>
                  <td>{t.kind === 'cancel_feedback' ? `Résiliation (${REASONS[t.reason] || 'sans motif'})` : 'Ticket'}</td>
                  <td style={{ whiteSpace: 'pre-wrap' }}>
                    {t.subject && <strong>{t.subject}</strong>}
                    {t.subject && t.message ? '\n' : ''}
                    {t.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
