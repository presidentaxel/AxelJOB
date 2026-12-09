import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { HiArrowLeft, HiMap } from 'react-icons/hi2';
import { apiGet } from '../api';
import { APP_ROUTES } from '../lib/appRoutes';
import Button from './ui/Button.jsx';

/**
 * Parcours clients (AXE-1401), réservé aux admins support.
 * Vue globale sur /app/parcours, vue d'un compte sur /app/parcours/<uuid>.
 * Aucun e-mail ni nom : uniquement l'identifiant du compte.
 */

const PERIODS = [
  { days: 7, label: '7 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '90 jours' },
  { days: 0, label: 'Depuis le début' },
];

const STEP_SHORT = {
  created: 'Créé',
  cv: 'CV',
  adapt: 'Adapté',
  download: 'Téléchargé',
  return: 'Revenu',
  pro: 'Pro',
};
const STEP_KEYS = Object.keys(STEP_SHORT);

const PROVIDERS = { google: 'Google', linkedin_oidc: 'LinkedIn', linkedin: 'LinkedIn', email: 'E-mail' };
const ONBOARDING = { file_upload: "import d'un fichier", upload: 'import', manual: 'saisie manuelle', linkedin: 'LinkedIn' };
// Navigation : masquée par défaut dans la timeline pour garder les actions lisibles.
const NAV_EVENTS = new Set(['page_view', 'page_engagement']);

function formatDate(iso, withTime = true) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-FR', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}

function formatTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDelay(fromIso, toIso) {
  if (!fromIso || !toIso) return '';
  const minutes = (new Date(toIso) - new Date(fromIso)) / 60000;
  if (minutes < 1) return "moins d'1 min";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 60 * 48) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} j`;
}

function formatMinutes(value) {
  if (value == null) return '-';
  if (value < 60) return `${Math.round(value)} min`;
  if (value < 2880) return `${Math.round(value / 60)} h`;
  return `${Math.round(value / 1440)} j`;
}

function pct(n, total) {
  return total ? `${Math.round((n / total) * 100)} %` : '-';
}

/** Libellé lisible d'un événement, avec un détail court et un ton. */
function describeEvent(event) {
  const c = event.context || {};
  switch (event.type) {
    case 'page_view':
      return { label: `Page ${c.path || ''}`.trim(), tone: 'nav' };
    case 'page_engagement':
      return {
        label: `Temps passé sur ${c.path || 'la page'}`,
        detail: c.duration_ms != null ? `${Math.round(c.duration_ms / 1000)} s` : '',
        tone: 'nav',
      };
    case 'login':
      return { label: 'Connexion', detail: PROVIDERS[c.method] || c.method || '', tone: 'neutral' };
    case 'onboarding_method_chosen':
      return { label: 'Onboarding commencé', detail: ONBOARDING[c.method] || c.method || '', tone: 'neutral' };
    case 'onboarding_completed':
      return { label: 'Onboarding terminé', tone: 'success' };
    case 'onboarding_skipped':
      return { label: 'Onboarding passé', tone: 'warning' };
    case 'cv_import': {
      const score = c.import_profile?.score;
      const bits = [c.file_type?.toUpperCase(), score != null ? `lecture ${score}/100` : '', c.ocr ? 'OCR' : ''];
      return { label: 'CV importé', detail: bits.filter(Boolean).join(' · '), tone: 'success' };
    }
    case 'profile_saved': {
      const exp = c.n_experiences ?? c.nb_experiences;
      const form = c.n_formations ?? c.nb_formations;
      const bits = [exp != null ? `${exp} exp.` : '', form != null ? `${form} form.` : ''];
      return { label: 'Profil enregistré', detail: bits.filter(Boolean).join(' · '), tone: 'neutral' };
    }
    case 'adapt_cta_clicked':
      return { label: 'Clic sur Adapter', tone: 'neutral' };
    case 'job_description_pasted':
      return {
        label: 'Offre collée',
        detail: c.word_count === 1 ? '1 mot, sans doute un lien' : c.word_count != null ? `${c.word_count} mots` : '',
        tone: 'neutral',
      };
    case 'adaptation_started':
      return { label: 'Adaptation lancée', tone: 'neutral' };
    case 'adaptation_completed': {
      const ats = c.score_ats_before != null && c.score_ats_after != null ? `ATS ${c.score_ats_before} → ${c.score_ats_after}` : '';
      return { label: 'Adaptation terminée', detail: ats, tone: 'success' };
    }
    case 'adaptation_failed':
      return { label: 'Adaptation échouée', detail: c.step || '', tone: 'danger' };
    case 'adaptation_rated':
      return { label: 'Adaptation notée', detail: c.rating === 'up' ? '👍' : c.rating === 'down' ? '👎' : '', tone: c.rating === 'down' ? 'warning' : 'success' };
    case 'cv_manually_edited':
      return { label: 'CV modifié à la main', tone: 'neutral' };
    case 'template_changed':
      return { label: 'Modèle changé', detail: c.template_id || '', tone: 'neutral' };
    case 'ats_details_opened':
      return { label: 'Détail ATS ouvert', detail: c.score != null ? `score ${c.score}` : '', tone: 'neutral' };
    case 'pdf_generated':
    case 'base_cv_pdf_downloaded':
      return { label: 'CV téléchargé', detail: (c.export_format || 'pdf').toUpperCase(), tone: 'success' };
    case 'export_dossier':
      return { label: 'Dossier exporté', tone: 'success' };
    case 'statut_changed':
      return { label: 'Candidature mise à jour', detail: [c.statut_prev, c.statut_new].filter(Boolean).join(' → '), tone: 'neutral' };
    case 'source_offre_submitted':
      return { label: "Source de l'offre indiquée", detail: c.source_offre || '', tone: 'neutral' };
    case 'refus_reason_submitted':
      return { label: 'Motif de refus indiqué', tone: 'neutral' };
    case 'interview_feedback_submitted':
      return { label: "Retour d'entretien", tone: 'success' };
    case 'new_candidature_workspace':
      return { label: 'Nouvelle candidature', tone: 'neutral' };
    case 'first_offer_nudge_cta':
      return { label: 'Incitation 1re offre', detail: c.action || '', tone: 'neutral' };
    case 'promo_code_redeemed':
      return { label: 'Code promo utilisé', tone: 'success' };
    default:
      return { label: event.type, tone: 'neutral' };
  }
}

/** Regroupe les événements par session, dans l'ordre chronologique. */
function groupBySession(events) {
  const groups = [];
  for (const event of events) {
    const last = groups[groups.length - 1];
    const key = event.session_id || 'sans-session';
    if (last && last.key === key) last.events.push(event);
    else groups.push({ key, events: [event] });
  }
  return groups;
}

function StageDots({ steps }) {
  return (
    <span className="journey-dots" aria-label={STEP_KEYS.filter((k) => steps?.[k]).map((k) => STEP_SHORT[k]).join(', ')}>
      {STEP_KEYS.map((key) => (
        <span key={key} className={`journey-dot ${steps?.[key] ? 'journey-dot--on' : ''}`} title={STEP_SHORT[key]} />
      ))}
    </span>
  );
}

function Overview({ data, onOpen }) {
  const total = data.total || 0;
  const step = (key) => data.funnel.find((s) => s.key === key)?.count || 0;
  const maxSource = Math.max(...data.sources.map((s) => s.count), 1);

  return (
    <>
      <div className="journey-kpis">
        <div className="journey-kpi">
          <span className="journey-kpi-value">{total}</span>
          <span className="journey-kpi-label">comptes créés</span>
        </div>
        <div className="journey-kpi">
          <span className="journey-kpi-value">{pct(step('adapt'), total)}</span>
          <span className="journey-kpi-label">ont adapté un CV</span>
        </div>
        <div className="journey-kpi">
          <span className="journey-kpi-value">{formatMinutes(data.median_minutes_to_adapt)}</span>
          <span className="journey-kpi-label">médiane jusqu&apos;à la 1re adaptation</span>
        </div>
        <div className="journey-kpi">
          <span className="journey-kpi-value">{pct(step('return'), total)}</span>
          <span className="journey-kpi-label">sont revenus un autre jour</span>
        </div>
      </div>

      <div className="journey-grid">
        <section className="journey-card" aria-labelledby="journey-funnel-title">
          <h2 id="journey-funnel-title" className="ds-heading-md journey-card-title">Entonnoir</h2>
          <ol className="journey-funnel">
            {data.funnel.map((s, i) => {
              const prev = i > 0 ? data.funnel[i - 1].count : null;
              const lost = prev != null ? prev - s.count : 0;
              return (
                <li key={s.key} className="journey-funnel-row">
                  <div className="journey-funnel-head">
                    <span className="ds-label-md">{s.label}</span>
                    <span className="journey-funnel-count">
                      {s.count} <span className="journey-muted">{pct(s.count, total)}</span>
                    </span>
                  </div>
                  <div className="journey-bar">
                    <div className="journey-bar-fill" style={{ width: `${total ? (s.count / total) * 100 : 0}%` }} />
                  </div>
                  {lost > 0 && <span className="journey-funnel-lost">−{lost} depuis l&apos;étape précédente</span>}
                </li>
              );
            })}
          </ol>
        </section>

        <section className="journey-card" aria-labelledby="journey-sources-title">
          <h2 id="journey-sources-title" className="ds-heading-md journey-card-title">D&apos;où ils viennent</h2>
          {data.sources.length === 0 && <p className="journey-muted">Aucun compte sur la période.</p>}
          <ul className="journey-sources">
            {data.sources.map((s) => (
              <li key={s.source} className="journey-source-row">
                <span className="journey-source-name">{s.source}</span>
                <div className="journey-bar journey-bar--thin">
                  <div className="journey-bar-fill journey-bar-fill--accent" style={{ width: `${(s.count / maxSource) * 100}%` }} />
                </div>
                <span className="journey-source-count" title={`${s.adapted} ont adapté un CV`}>
                  {s.count} <span className="journey-muted">· {pct(s.adapted, s.count)} adaptent</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="journey-card" aria-labelledby="journey-accounts-title">
        <h2 id="journey-accounts-title" className="ds-heading-md journey-card-title">Comptes</h2>
        <div className="monitoring-table-wrap">
          <table className="monitoring-table journey-table">
            <thead>
              <tr>
                <th>Créé le</th>
                <th>Source</th>
                <th>Connexion</th>
                <th>Parcours</th>
                <th>Adaptations</th>
                <th>Dernière activité</th>
                <th aria-label="Ouvrir" />
              </tr>
            </thead>
            <tbody>
              {data.accounts.length === 0 && (
                <tr>
                  <td colSpan={7} className="journey-muted">Aucun compte créé sur la période.</td>
                </tr>
              )}
              {data.accounts.map((a) => (
                <tr key={a.user_id} className="journey-table-row" onClick={() => onOpen(a.user_id)}>
                  <td>{formatDate(a.created_at)}</td>
                  <td><span className="journey-chip">{a.source}</span></td>
                  <td>{PROVIDERS[a.provider] || a.provider}</td>
                  <td>
                    <StageDots steps={a.steps} />
                    {a.plan === 'pro' && <span className="journey-chip journey-chip--pro">Pro</span>}
                  </td>
                  <td>{a.n_adaptations}</td>
                  <td>{formatDate(a.last_at)}</td>
                  <td>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(a.user_id);
                      }}
                    >
                      Voir
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function AccountJourney({ data, onBack }) {
  const [showNav, setShowNav] = useState(false);
  const { account, events } = data;
  const visible = useMemo(() => (showNav ? events : events.filter((e) => !NAV_EVENTS.has(e.type))), [events, showNav]);
  const groups = useMemo(() => groupBySession(visible), [visible]);
  const hidden = events.length - visible.length;

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="journey-back">
        <HiArrowLeft aria-hidden /> Tous les comptes
      </Button>

      <section className="journey-card journey-account-head">
        <div>
          <p className="ds-label-sm journey-muted">Compte</p>
          <p className="ds-mono-sm" title={account.user_id}>{account.user_id}</p>
        </div>
        <dl className="journey-facts">
          <div><dt>Créé le</dt><dd>{formatDate(account.created_at)}</dd></div>
          <div><dt>Source</dt><dd><span className="journey-chip">{account.source}</span></dd></div>
          <div><dt>Connexion</dt><dd>{PROVIDERS[account.provider] || account.provider}</dd></div>
          <div><dt>Plan</dt><dd>{account.plan === 'pro' ? 'Pro' : 'Gratuit'}</dd></div>
          <div><dt>Sessions</dt><dd>{account.n_sessions}</dd></div>
          <div><dt>Dernière activité</dt><dd>{formatDate(account.last_at)}</dd></div>
        </dl>
      </section>

      <section className="journey-card" aria-labelledby="journey-steps-title">
        <h2 id="journey-steps-title" className="ds-heading-md journey-card-title">Étapes</h2>
        <ol className="journey-stepper">
          {STEP_KEYS.map((key) => {
            const at = account.steps[key];
            return (
              <li key={key} className={`journey-step ${at ? 'journey-step--done' : ''}`}>
                <span className="journey-step-dot" aria-hidden />
                <span className="ds-label-md">{STEP_SHORT[key]}</span>
                <span className="journey-step-when">
                  {at ? (key === 'created' ? formatDate(at, false) : `+ ${formatDelay(account.created_at, at)}`) : 'pas encore'}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="journey-card" aria-labelledby="journey-timeline-title">
        <div className="journey-card-head">
          <h2 id="journey-timeline-title" className="ds-heading-md journey-card-title">Timeline</h2>
          <label className="journey-toggle">
            <input type="checkbox" checked={showNav} onChange={(e) => setShowNav(e.target.checked)} />
            Afficher la navigation{!showNav && hidden > 0 ? ` (${hidden})` : ''}
          </label>
        </div>
        {groups.length === 0 && <p className="journey-muted">Aucun événement pour ce compte.</p>}
        {groups.map((group, gi) => {
          const first = group.events[0].at;
          const last = group.events[group.events.length - 1].at;
          return (
            <div key={`${group.key}-${gi}`} className="journey-session">
              <p className="journey-session-head">
                <span className="ds-label-md">Session {gi + 1}</span>
                <span className="journey-muted">
                  {formatDate(first)} · {formatDelay(first, last) || "moins d'1 min"}
                </span>
              </p>
              <ul className="journey-timeline">
                {group.events.map((event, i) => {
                  const d = describeEvent(event);
                  return (
                    <li key={`${event.at}-${i}`} className={`journey-event journey-event--${d.tone}`}>
                      <span className="journey-event-time ds-mono-sm">{formatTime(event.at)}</span>
                      <span className="journey-event-dot" aria-hidden />
                      <span className="journey-event-label">{d.label}</span>
                      {d.detail && <span className="journey-event-detail">{d.detail}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>
    </>
  );
}

export default function CustomerJourneys({ usage }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const visible = pathname.startsWith(APP_ROUTES.parcours);
  const selectedId = visible ? pathname.slice(APP_ROUTES.parcours.length).replace(/^\/+|\/+$/g, '') : '';
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState(null);
  const [account, setAccount] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      setOverview(await apiGet(`/api/admin/journeys?days=${days}`));
    } catch (e) {
      setOverview(null);
      setError(e.status === 403 ? "Tu n'as pas accès à cette page." : e.message || 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [days]);

  const loadAccount = useCallback(async (userId) => {
    setError('');
    setLoading(true);
    setAccount(null);
    try {
      setAccount(await apiGet(`/api/admin/journeys/${encodeURIComponent(userId)}`));
    } catch (e) {
      setError(e.status === 404 ? 'Compte introuvable.' : e.message || 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible || !usage?.is_support) return;
    if (selectedId) loadAccount(selectedId);
    else loadOverview();
  }, [visible, usage?.is_support, selectedId, loadAccount, loadOverview]);

  // Monté sur toutes les vues (panneau caché) : ne rediriger que sur /app/parcours.
  useEffect(() => {
    if (!usage || usage.is_support || !visible) return;
    navigate(APP_ROUTES.cv, { replace: true });
  }, [usage, visible, navigate]);

  if (!usage?.is_support) return null;

  return (
    <div className="monitoring-page journey-page">
      <div className="support-hero monitoring-hero">
        <h1 className="support-hero-title">
          <HiMap className="monitoring-hero-icon" aria-hidden />
          Parcours clients
        </h1>
        <p className="support-hero-subtitle">
          Ce que font les nouveaux comptes, de l&apos;arrivée au téléchargement du CV. Aucun e-mail n&apos;est affiché.
        </p>
      </div>

      <div className="page-content journey-content">
        {!selectedId && (
          <div className="journey-toolbar">
            <div className="journey-periods" role="group" aria-label="Période">
              {PERIODS.map((p) => (
                <Button
                  key={p.days}
                  type="button"
                  size="sm"
                  variant={days === p.days ? 'primary' : 'secondary'}
                  aria-pressed={days === p.days}
                  onClick={() => setDays(p.days)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={loadOverview} disabled={loading}>
              Actualiser
            </Button>
          </div>
        )}

        {error && <p className="monitoring-error">{error}</p>}
        {loading && <p className="journey-muted">Chargement…</p>}

        {!loading && !selectedId && overview && <Overview data={overview} onOpen={(id) => navigate(`${APP_ROUTES.parcours}/${id}`)} />}
        {!loading && selectedId && account && <AccountJourney data={account} onBack={() => navigate(APP_ROUTES.parcours)} />}
        {!loading && selectedId && !account && (
          <Button type="button" variant="ghost" size="sm" onClick={() => navigate(APP_ROUTES.parcours)} className="journey-back">
            <HiArrowLeft aria-hidden /> Tous les comptes
          </Button>
        )}
      </div>
    </div>
  );
}
