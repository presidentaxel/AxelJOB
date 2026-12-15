import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiDownload, apiGet, apiPost, apiPut } from '../api';
import { isAnalyticsOptedOut, setAnalyticsOptOut } from '../analyticsSession';
import { supabase } from '../lib/supabase';
import ConfirmDialog from './ui/ConfirmDialog.jsx';
import {
  STORAGE_PDF_EXPORT_FILENAME_PATTERN,
  STORAGE_PRE_EXPORT_TEMPLATE_OPTIONS_DONE,
} from '../constants';
import {
  buildAdaptedPdfFilename,
  DEFAULT_PDF_EXPORT_FILENAME_PATTERN,
} from '../lib/pdfExportFilename';
import {
  clearCanvasLayoutDrafts,
  clearLayoutProposals,
  clearUserCanvasImageLibrary,
  getLocalDataSummary,
  resetEditorHints,
  resetGuidedTours,
} from '../lib/settingsLocalData.js';
import BetaModeToggle from './BetaModeToggle.jsx';
import Button from './ui/Button.jsx';
import TopbarPartnerCode from './TopbarPartnerCode';
import { analyticsAttrs } from '../lib/analyticsAttrs.js';
import { passwordRuleError, PASSWORD_MIN_LENGTH, PASSWORD_RULE_HINT } from '../lib/passwordRule.js';
import { useIsMobileViewport } from '../lib/useIsMobileViewport.js';
import { APP_ROUTES } from '../lib/appRoutes.js';
import '../styles/app/settings.css';

const PDF_VARIABLES = ['{prenom}', '{nom}', '{poste}', '{entreprise}'];

const SETTINGS_NAV = [
  { id: 'settings-account', label: 'Compte' },
  { id: 'settings-export', label: 'Export PDF' },
  { id: 'settings-editor', label: 'Éditeur' },
  { id: 'settings-privacy', label: 'Confidentialité' },
  { id: 'settings-delete', label: 'Supprimer le compte' },
];

function SettingsSection({ id, title, lead, children }) {
  const sectionId = id.replace(/-title$/, '');
  return (
    <section
      id={sectionId}
      className="settings-section"
      aria-labelledby={id}
    >
      <h2 id={id} className="settings-section__title">{title}</h2>
      {lead && <p className="settings-section__lead">{lead}</p>}
      {children}
    </section>
  );
}

function SettingsListRow({ label, detail, onClear, disabled, actionLabel = 'Effacer' }) {
  return (
    <div className="settings-list-row">
      <div className="settings-list-row__text">
        <strong>{label}</strong>
        {detail && <span>{detail}</span>}
      </div>
      <Button type="button" variant="tertiary" size="sm" onClick={onClear} disabled={disabled}>
        {actionLabel}
      </Button>
    </div>
  );
}

/**
 * Page Paramètres : compte, export PDF, éditeur, confidentialité, suppression du compte.
 * La barre latérale mène aussi au Support : c'est la seule navigation de la page (AXE-1563).
 */
export default function SettingsView({
  session,
  usage,
  templateId,
  templatesList = [],
  onUpgradeClick,
  onBillingPortalClick,
  onUsageRefresh,
  onCookieSettingsClick,
}) {
  const isMobile = useIsMobileViewport();
  const [profileBasics, setProfileBasics] = useState({ prenom: '', nom: '', titre_professionnel: '' });
  const [profileLoading, setProfileLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [pdfPattern, setPdfPattern] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_PDF_EXPORT_FILENAME_PATTERN)
        || DEFAULT_PDF_EXPORT_FILENAME_PATTERN;
    } catch {
      return DEFAULT_PDF_EXPORT_FILENAME_PATTERN;
    }
  });

  const draftUserId = session?.user?.id || '';
  const [localSummary, setLocalSummary] = useState(() => getLocalDataSummary(draftUserId));

  const [setPasswordOpen, setSetPasswordOpen] = useState(false);
  const [setPasswordNew, setSetPasswordNew] = useState('');
  const [setPasswordConfirm, setSetPasswordConfirm] = useState('');
  const [setPasswordLoading, setSetPasswordLoading] = useState(false);
  const [setPasswordError, setSetPasswordError] = useState('');
  const [exportLoading, setExportLoading] = useState(false);
  const [exportError, setExportError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [cancelSubOpen, setCancelSubOpen] = useState(false);
  const [cancelSubChecked, setCancelSubChecked] = useState(false);
  const [cancelSubAck, setCancelSubAck] = useState(false);
  const [deleteCopied, setDeleteCopied] = useState(false);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const deleteCopiedTimer = useRef(null);

  const pdfPatternInputRef = useRef(null);
  const messageTimerRef = useRef(null);
  const stackRef = useRef(null);
  const [activeSectionId, setActiveSectionId] = useState('settings-account');
  const [audienceOn, setAudienceOn] = useState(() => !isAnalyticsOptedOut());

  const navItems = useMemo(
    () => SETTINGS_NAV.filter((item) => !item.when || item.when(usage)),
    [usage],
  );

  const refreshLocalSummary = useCallback(() => {
    setLocalSummary(getLocalDataSummary(draftUserId));
  }, [draftUserId]);

  useEffect(() => {
    setLocalSummary(getLocalDataSummary(draftUserId));
  }, [draftUserId]);

  useEffect(() => {
    if (!navItems.length) return undefined;
    if (!navItems.some((item) => item.id === activeSectionId)) {
      setActiveSectionId(navItems[0].id);
    }
    return undefined;
  }, [navItems, activeSectionId]);

  useEffect(() => {
    const stack = stackRef.current;
    if (!stack || !navItems.length) return undefined;

    const sections = navItems
      .map((item) => document.getElementById(item.id))
      .filter(Boolean);
    if (!sections.length) return undefined;

    const root = stack.closest('.app-page');
    const ratios = new Map();

    const pickActive = () => {
      let bestId = navItems[0].id;
      let bestRatio = -1;
      for (const section of sections) {
        const ratio = ratios.get(section.id) ?? 0;
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestId = section.id;
        }
      }
      if (bestRatio <= 0) {
        // Fallback : première section dont le top est au-dessus du milieu du root
        const rootTop = root ? root.getBoundingClientRect().top : 0;
        const midpoint = rootTop + (root ? root.clientHeight * 0.28 : 120);
        for (const section of sections) {
          const top = section.getBoundingClientRect().top;
          if (top <= midpoint) bestId = section.id;
        }
      }
      setActiveSectionId((prev) => (prev === bestId ? prev : bestId));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        pickActive();
      },
      {
        root: root || null,
        rootMargin: '-12% 0px -62% 0px',
        threshold: [0, 0.08, 0.2, 0.35, 0.5, 0.75, 1],
      },
    );

    sections.forEach((section) => observer.observe(section));
    pickActive();
    return () => observer.disconnect();
  }, [navItems]);

  const scrollToSection = useCallback((sectionId) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveSectionId(sectionId);
    try {
      window.history.replaceState(null, '', `#${sectionId}`);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash || !navItems.some((item) => item.id === hash)) return undefined;
    const t = window.setTimeout(() => scrollToSection(hash), 0);
    return () => window.clearTimeout(t);
  }, [navItems, scrollToSection]);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setProfileLoading(true);
    apiGet('/api/cv?profile=1')
      .then((data) => {
        if (cancelled || !data) return;
        setProfileBasics({
          prenom: data.prenom || '',
          nom: data.nom || '',
          titre_professionnel: data.titre_professionnel || '',
        });
      })
      .catch(() => { /* aperçu PDF avec valeurs par défaut */ })
      .finally(() => {
        if (!cancelled) setProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  // L'opposition est aussi enregistrée sur le compte : elle suit l'utilisateur sur ses appareils (AXE-1539).
  const accountId = session?.user?.id;
  useEffect(() => {
    if (!accountId) return;
    apiGet('/api/account/analytics-opt-out')
      .then((data) => {
        if (data?.opt_out) {
          setAnalyticsOptOut(true);
          setAudienceOn(false);
        }
      })
      .catch(() => { /* garde le choix du navigateur */ });
  }, [accountId]);

  const changeAudience = async (on) => {
    setAnalyticsOptOut(!on);
    setAudienceOn(on);
    if (!session) return;
    try {
      await apiPut('/api/account/analytics-opt-out', { opt_out: !on });
    } catch {
      setError('Impossible d’enregistrer ce choix sur ton compte. Réessaie plus tard.');
    }
  };

  useEffect(() => () => {
    if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
  }, []);

  const showSuccess = (text) => {
    setError('');
    setMessage(text);
    if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
    messageTimerRef.current = setTimeout(() => setMessage(''), 5000);
  };

  const downloadMyData = async () => {
    setExportError('');
    setExportLoading(true);
    try {
      await apiDownload('/api/account/export', 'axeljob-mes-donnees.zip');
      showSuccess('Tes données sont téléchargées.');
    } catch (e) {
      setExportError(e?.message || 'Le téléchargement a échoué. Réessaie dans un moment.');
    } finally {
      setExportLoading(false);
    }
  };

  const templateName = useMemo(() => {
    const t = templatesList.find((x) => x.id === templateId);
    return t?.name || templateId || '-';
  }, [templatesList, templateId]);

  const pdfExportFilenameExample = useMemo(
    () => buildAdaptedPdfFilename(pdfPattern, {
      prenom: profileBasics.prenom,
      nom: profileBasics.nom,
      poste: profileBasics.titre_professionnel || 'Intitulé du poste',
      entreprise: 'Entreprise',
    }),
    [pdfPattern, profileBasics.prenom, profileBasics.nom, profileBasics.titre_professionnel],
  );

  const saveExportPrefs = useCallback(() => {
    const trimmedPattern = pdfPattern.trim() || DEFAULT_PDF_EXPORT_FILENAME_PATTERN;
    try {
      localStorage.setItem(STORAGE_PDF_EXPORT_FILENAME_PATTERN, trimmedPattern);
      setPdfPattern(trimmedPattern);
      showSuccess('Préférences d’export enregistrées.');
    } catch {
      setError('Impossible d’enregistrer les préférences d’export.');
    }
  }, [pdfPattern]);

  const insertPdfVariable = useCallback((token) => {
    const input = pdfPatternInputRef.current;
    if (!input) {
      setPdfPattern((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
      return;
    }
    const start = input.selectionStart ?? pdfPattern.length;
    const end = input.selectionEnd ?? start;
    const next = pdfPattern.slice(0, start) + token + pdfPattern.slice(end);
    setPdfPattern(next);
    requestAnimationFrame(() => {
      input.focus();
      const pos = start + token.length;
      input.setSelectionRange(pos, pos);
    });
  }, [pdfPattern]);

  // Confirmation en cours : { title, message, confirmLabel, onConfirm } (AXE-1564).
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const closeConfirm = useCallback(() => setPendingConfirm(null), []);

  const runLocalClear = useCallback((label, fn) => {
    setPendingConfirm({
      title: `Effacer ${label} sur cet appareil ?`,
      message: 'Cette action est irréversible.',
      confirmLabel: 'Effacer',
      onConfirm: () => {
        if (fn()) {
          refreshLocalSummary();
          showSuccess(`${label} effacé.`);
        } else {
          setError(`Impossible d’effacer ${label}.`);
        }
      },
    });
  }, [refreshLocalSummary]);

  const accountEmail = session?.user?.email || '-';
  const isPro = usage?.plan === 'pro' || usage?.paywall_disabled;
  const proSubscriptionActive = ['active', 'trialing'].includes(
    String(usage?.stripe_subscription?.status || '').toLowerCase(),
  );

  // Rétractation (AXE-1634) : 14 jours après la souscription, date donnée par le backend.
  // Heure lue à l'ouverture de la page : passé le délai, le backend refuse de toute façon.
  const [openedAt] = useState(() => Date.now());
  const withdrawalUntil = Number(usage?.stripe_subscription?.withdrawal_until || 0);
  const canWithdraw = isPro && !usage?.paywall_disabled && proSubscriptionActive
    && withdrawalUntil * 1000 > openedAt;

  const withdraw = async () => {
    setWithdrawLoading(true);
    try {
      const data = await apiPost('/api/withdraw-subscription', {});
      showSuccess(`Rétractation enregistrée. Remboursement : ${data?.refund_label || '0,00 €'}. Un e-mail de confirmation t’a été envoyé.`);
      if (typeof onUsageRefresh === 'function') onUsageRefresh();
    } catch (e) {
      setError(e.message || 'Impossible de traiter la rétractation. Réessaie ou contacte le support.');
    } finally {
      setWithdrawLoading(false);
    }
  };

  const resetDelete = useCallback(() => {
    setDeleteOpen(false);
    setDeleteConfirm('');
    setDeleteError('');
    setCancelSubOpen(false);
    setCancelSubChecked(false);
    setCancelSubAck(false);
    setDeleteCopied(false);
    window.clearTimeout(deleteCopiedTimer.current);
  }, []);

  const copyDeleteWord = useCallback(async () => {
    const word = 'SUPPRIMER';
    try {
      await navigator.clipboard.writeText(word);
    } catch {
      const area = document.createElement('textarea');
      area.value = word;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setDeleteCopied(true);
    window.clearTimeout(deleteCopiedTimer.current);
    deleteCopiedTimer.current = window.setTimeout(() => setDeleteCopied(false), 2000);
  }, []);

  const startDelete = useCallback(() => {
    setDeleteError('');
    setDeleteConfirm('');
    if (proSubscriptionActive && !cancelSubAck) {
      setCancelSubChecked(false);
      setCancelSubOpen(true);
      return;
    }
    setDeleteOpen(true);
  }, [proSubscriptionActive, cancelSubAck]);

  return (
    <div className="settings-page">
      {message && <div className="settings-toast settings-toast--success" role="status">{message}</div>}
      {error && <div className="settings-toast settings-toast--error" role="alert">{error}</div>}

      <div className="settings-shell">
        <aside className="settings-rail" aria-label="Sections des paramètres">
          <nav className="settings-rail-nav">
            {navItems.map((item) => {
              const isActive = activeSectionId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`settings-rail-link${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={(e) => {
                    if (
                      e.button !== 0
                      || e.metaKey
                      || e.ctrlKey
                      || e.shiftKey
                      || e.altKey
                    ) return;
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                >
                  {item.label}
                </a>
              );
            })}
            <Link to={APP_ROUTES.compteSupport} className="settings-rail-link settings-rail-link--page" {...analyticsAttrs('settings-rail-link-support', 'nav', 'tertiary', 'nav')}>
              Support
            </Link>
          </nav>
        </aside>

        <div className="settings-stack" ref={stackRef}>
      <SettingsSection id="settings-account-title" title="Compte" lead="Identité, abonnement et accès au profil CV.">
        <dl className="settings-meta">
          <dt>Email</dt>
          <dd>{accountEmail}</dd>
          {usage && (
            <>
              <dt>Plan</dt>
              <dd>
                <span className={`settings-plan-badge ${isPro ? 'settings-plan-badge--pro' : ''}`}>
                  {isPro ? 'Pro' : 'Gratuit'}
                </span>
              </dd>
              {usage.adaptations_used != null && (
                <>
                  <dt>Adaptations</dt>
                  <dd>
                    {isPro
                      ? `${usage.adaptations_used} adaptation${usage.adaptations_used > 1 ? 's' : ''} · illimité`
                      : `${usage.adaptations_used}${usage.adaptations_limit ? ` / ${usage.adaptations_limit}` : ''}`}
                  </dd>
                </>
              )}
            </>
          )}
        </dl>
        {/* Code partenaire ou concours : ici plutôt que dans le menu Compte (AXE-1565). */}
        <div className="settings-partner-code">
          <TopbarPartnerCode onSuccess={(res) => { if (res?.bonus_added) onUsageRefresh?.(); }} />
        </div>
        <div className="settings-actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setSetPasswordOpen(true);
              setSetPasswordNew('');
              setSetPasswordConfirm('');
              setSetPasswordError('');
            }}
            {...analyticsAttrs('settings-account-cta-password', 'account', 'secondary', 'cta')}
          >
            Mot de passe
          </Button>
          {usage && !isPro && typeof onUpgradeClick === 'function' && (
            <Button type="button" variant="primary" size="sm" onClick={onUpgradeClick} {...analyticsAttrs('settings-account-cta-upgrade', 'account', 'primary', 'cta')}>
              Passer Pro
            </Button>
          )}
          {usage && isPro && usage.stripe_subscription && typeof onBillingPortalClick === 'function' && (
            <Button type="button" variant="secondary" size="sm" onClick={onBillingPortalClick} {...analyticsAttrs('settings-account-cta-billing', 'account', 'secondary', 'cta')}>
              Gérer l&apos;abonnement
            </Button>
          )}
          {usage && canWithdraw && (
            <Button type="button" variant="tertiary" size="sm" onClick={() => setPendingConfirm({
              title: 'Renoncer au contrat Pro ?',
              message: 'L’abonnement s’arrête tout de suite, ton compte repasse en gratuit et tu es remboursé du montant payé moins les jours déjà utilisés.',
              confirmLabel: 'Renoncer au contrat',
              onConfirm: withdraw,
            })} disabled={withdrawLoading} loading={withdrawLoading} {...analyticsAttrs('settings-account-cta-withdraw', 'account', 'tertiary', 'cta')}>
              Renoncer au contrat ici
            </Button>
          )}
        </div>
        <p className="settings-inline-meta">
          <Link to="/app/profil" className="settings-text-link">Ouvrir le profil CV</Link>
          {templateName && templateName !== '-' && (
            <span className="settings-inline-meta__muted">Modèle&nbsp;: {templateName}</span>
          )}
        </p>
      </SettingsSection>

      <SettingsSection
        id="settings-export-title"
        title="Export PDF"
        lead="Nom de fichier suggéré à l’enregistrement d’un CV adapté."
      >
        <div className="settings-export-layout">
          <div className="settings-export-layout__col">
            <label className="settings-field">
              Modèle du nom de fichier
              <input
                ref={pdfPatternInputRef}
                className="ds-input"
                type="text"
                value={pdfPattern}
                onChange={(e) => setPdfPattern(e.target.value)}
                spellCheck={false}
              />
            </label>
            <div className="settings-chips" aria-label="Variables">
              {PDF_VARIABLES.map((token) => (
                <button key={token} type="button" className="settings-chip" onClick={() => insertPdfVariable(token)}>
                  {token}
                </button>
              ))}
            </div>
            <p className="settings-preview">
              Aperçu
              <code>{profileLoading ? '…' : pdfExportFilenameExample}</code>
            </p>
          </div>
        </div>
        <div className="settings-actions">
          <Button type="button" variant="primary" size="sm" onClick={saveExportPrefs} {...analyticsAttrs('settings-export-cta-save', 'export', 'primary', 'cta')}>
            Enregistrer
          </Button>
          <Button
            type="button"
            variant="tertiary"
            size="sm"
            onClick={() => setPdfPattern(DEFAULT_PDF_EXPORT_FILENAME_PATTERN)}
          >
            Réinitialiser le modèle
          </Button>
        </div>
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          className="settings-export-reset-prefs"
          onClick={() => {
            try {
              localStorage.removeItem(STORAGE_PRE_EXPORT_TEMPLATE_OPTIONS_DONE);
              showSuccess('Le panneau de personnalisation réapparaîtra avant le prochain export.');
            } catch {
              setError('Impossible de réinitialiser cette préférence.');
            }
          }}
        >
          Réafficher la personnalisation avant export
        </Button>
      </SettingsSection>

      <SettingsSection
        id="settings-editor-title"
        title="Éditeur"
        lead="Nouvel éditeur et données locales (non synchronisées entre appareils)."
      >
        {/* Téléphone : pas d'éditeur de mise en page, donc pas de réglage (AXE-1306). */}
        {!isMobile && (
          <div className="settings-row">
            <div className="settings-row__text">
              <strong>Nouvel éditeur</strong>
              <p>Canvas libre, score ATS et barre d&apos;outils avancée.</p>
            </div>
            <BetaModeToggle />
          </div>
        )}
        <h3 className="settings-subsection-title">Données sur cet appareil</h3>
        <div className="settings-list-grid">
          <div className="settings-list-grid__col">
            <SettingsListRow
              label="Brouillons canvas"
              detail={localSummary.draftCount ? `${localSummary.draftCount} brouillon(s)` : 'Vide'}
              disabled={!localSummary.draftCount}
              onClear={() => runLocalClear('les brouillons canvas', () => clearCanvasLayoutDrafts(draftUserId))}
            />
            <SettingsListRow
              label="Modèles canvas enregistrés"
              detail={localSummary.proposalCount ? `${localSummary.proposalCount} modèle(s)` : 'Vide'}
              disabled={!localSummary.proposalCount}
              onClear={() => runLocalClear('les modèles canvas', clearLayoutProposals)}
            />
            <SettingsListRow
              label="Bibliothèque d'images"
              detail={localSummary.imageCount ? `${localSummary.imageCount} image(s)` : 'Vide'}
              disabled={!localSummary.imageCount}
              onClear={() => runLocalClear('la bibliothèque d\'images', clearUserCanvasImageLibrary)}
            />
          </div>
          <div className="settings-list-grid__col">
            <hr className="settings-divider settings-divider--mobile-only" />
            <SettingsListRow
              label="Visite guidée"
              detail="Réafficher les astuces au prochain passage"
              onClear={() => {
                if (resetGuidedTours(session?.user?.id)) showSuccess('Visite guidée réinitialisée.');
              }}
            />
            <SettingsListRow
              label="Astuces éditeur"
              detail="Bandeaux d'aide dans le nouvel éditeur"
              onClear={() => {
                if (resetEditorHints()) showSuccess('Astuces éditeur réinitialisées.');
              }}
            />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection id="settings-privacy-title" title="Confidentialité" lead="Tes données, les cookies et les statistiques d’utilisation.">
        <div>
          <div className="settings-list-row">
            <div className="settings-list-row__text">
              <strong>Mes données</strong>
              <span>Un fichier ZIP avec ton profil, tes candidatures, CV adaptés, lettres et fichiers déposés.</span>
            </div>
            <Button type="button" variant="tertiary" size="sm" loading={exportLoading} onClick={downloadMyData} aria-label="Télécharger mes données">
              {exportLoading ? 'Préparation…' : 'Télécharger'}
            </Button>
          </div>
          {typeof onCookieSettingsClick === 'function' && (
            <div className="settings-list-row">
              <div className="settings-list-row__text">
                <strong>Cookies</strong>
                <span>Choisis ce que le site peut déposer dans ce navigateur.</span>
              </div>
              <Button type="button" variant="tertiary" size="sm" onClick={onCookieSettingsClick} {...analyticsAttrs('settings-privacy-cta-cookies', 'privacy', 'tertiary', 'cta')}>
                Gérer
              </Button>
            </div>
          )}
          <label className="settings-list-row settings-switch-row">
            <span className="settings-list-row__text">
              <strong>Statistiques d&apos;utilisation</strong>
              <span>
                Pages vues et actions dans l&apos;application, pour l&apos;améliorer. Désactivé : plus
                rien n&apos;est enregistré pour ton compte ni depuis ce navigateur.
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="settings-switch__input"
              checked={audienceOn}
              onChange={(e) => changeAudience(e.target.checked)}
            />
            <span className="settings-switch" aria-hidden="true" />
          </label>
        </div>
        {exportError && <p className="ds-field-error" role="alert">{exportError}</p>}
        <nav className="settings-links settings-links--spaced" aria-label="Documents légaux">
          <Link to="/confidentialite">Politique de confidentialité</Link>
          <Link to="/cgu">CGU</Link>
          <Link to="/mentions-legales">Mentions légales</Link>
        </nav>
      </SettingsSection>

      <SettingsSection id="settings-delete-title" title="Supprimer le compte" lead="Efface ton compte et toutes ses données. Action irréversible.">
        <div className="settings-delete">
          {!deleteOpen ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="settings-delete-btn"
              onClick={startDelete}
              {...analyticsAttrs('settings-account-cta-delete', 'account', 'danger', 'cta')}
            >
              Supprimer mon compte
            </Button>
          ) : (
            <>
              <p className="settings-delete-warning">
                Ton profil, tes candidatures, CV adaptés, lettres, fichiers déposés et modèles de CV
                seront effacés définitivement. Les factures restent chez Stripe (obligation légale de 10 ans).
              </p>
              <div className="settings-field">
                <span className="settings-delete-confirm" id="settings-delete-prompt">
                  Écris
                  <span className="settings-delete-word">
                    <button type="button" className="settings-delete-token" onClick={copyDeleteWord}>
                      SUPPRIMER
                    </button>
                    <button
                      type="button"
                      className="settings-delete-copy"
                      aria-label="Copier SUPPRIMER"
                      onClick={copyDeleteWord}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    </button>
                  </span>
                  pour confirmer
                  <span className="settings-delete-copied" role="status" aria-live="polite">
                    {deleteCopied ? 'Copié' : ''}
                  </span>
                </span>
                <input
                  id="settings-delete-confirm"
                  className="ds-input"
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  autoComplete="off"
                  aria-labelledby="settings-delete-prompt"
                  aria-invalid={deleteError ? 'true' : undefined}
                />
              </div>
              {deleteError && <p className="ds-field-error">{deleteError}</p>}
              <div className="settings-actions">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={deleteLoading}
                  disabled={deleteLoading || deleteConfirm.trim() !== 'SUPPRIMER'}
                  onClick={async () => {
                    if (proSubscriptionActive && !cancelSubAck) {
                      setCancelSubChecked(false);
                      setCancelSubOpen(true);
                      return;
                    }
                    setDeleteError('');
                    setDeleteLoading(true);
                    try {
                      await apiPost('/api/account/delete', {
                        cancel_subscription: Boolean(proSubscriptionActive && cancelSubAck),
                      });
                      clearCanvasLayoutDrafts(session?.user?.id);
                      clearLayoutProposals();
                      clearUserCanvasImageLibrary();
                      if (supabase) await supabase.auth.signOut();
                      window.location.assign('/');
                    } catch (err) {
                      const message = err?.message || 'Suppression impossible. Réessaie.';
                      setDeleteError(message);
                      if (String(message).toLowerCase().includes('abonnement')) {
                        setCancelSubAck(false);
                        setCancelSubChecked(false);
                        setCancelSubOpen(true);
                      }
                      setDeleteLoading(false);
                    }
                  }}
                >
                  Confirmer la suppression
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  size="sm"
                  disabled={deleteLoading}
                  onClick={resetDelete}
                >
                  Annuler
                </Button>
              </div>
            </>
          )}
        </div>
      </SettingsSection>

        </div>
      </div>

      {cancelSubOpen && (
        <div
          className="settings-modal-overlay"
          onClick={resetDelete}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-cancel-sub-title"
        >
          <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="settings-cancel-sub-title">Abonnement Pro</h3>
            <p className="settings-section__lead">
              Supprimer ce compte annule aussi l&apos;abonnement Pro.
            </p>
            <label className="settings-delete-check">
              <input
                type="checkbox"
                checked={cancelSubChecked}
                onChange={(e) => setCancelSubChecked(e.target.checked)}
              />
              <span>J&apos;annule mon abonnement Pro.</span>
            </label>
            <div className="settings-modal__actions">
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={!cancelSubChecked}
                onClick={() => {
                  if (!cancelSubChecked) return;
                  setCancelSubAck(true);
                  setCancelSubOpen(false);
                  setDeleteOpen(true);
                }}
              >
                Continuer
              </Button>
              <Button type="button" variant="tertiary" size="sm" onClick={resetDelete}>
                Annuler
              </Button>
            </div>
          </div>
        </div>
      )}

      {setPasswordOpen && (
        <div
          className="settings-modal-overlay"
          onClick={() => setSetPasswordOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-password-title"
        >
          <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="settings-password-title">Définir un mot de passe</h3>
            <p className="settings-section__lead">
              Connexion par email + mot de passe, en plus des autres méthodes.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSetPasswordError('');
                if (passwordRuleError(setPasswordNew)) return;
                if (setPasswordNew !== setPasswordConfirm) {
                  setSetPasswordError('Les mots de passe ne correspondent pas.');
                  return;
                }
                setSetPasswordLoading(true);
                try {
                  const { error: updateErr } = await supabase.auth.updateUser({ password: setPasswordNew });
                  if (updateErr) throw updateErr;
                  showSuccess('Mot de passe enregistré.');
                  setSetPasswordOpen(false);
                } catch (err) {
                  setSetPasswordError(err?.message || 'Impossible de définir le mot de passe.');
                } finally {
                  setSetPasswordLoading(false);
                }
              }}
            >
              <label className="settings-field">
                Nouveau mot de passe
                <input
                  className="ds-input"
                  type="password"
                  value={setPasswordNew}
                  onChange={(e) => setSetPasswordNew(e.target.value)}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  aria-invalid={setPasswordError || (setPasswordNew && passwordRuleError(setPasswordNew)) ? 'true' : undefined}
                  aria-describedby="settings-password-rule"
                />
              </label>
              <p
                className={setPasswordNew && passwordRuleError(setPasswordNew) ? 'ds-field-error' : 'settings-field-hint'}
                id="settings-password-rule"
                aria-live="polite"
              >
                {(setPasswordNew && passwordRuleError(setPasswordNew)) || PASSWORD_RULE_HINT}
              </p>
              <label className="settings-field">
                Confirmer
                <input
                  className="ds-input"
                  type="password"
                  value={setPasswordConfirm}
                  onChange={(e) => setSetPasswordConfirm(e.target.value)}
                  autoComplete="new-password"
                  minLength={PASSWORD_MIN_LENGTH}
                  aria-invalid={setPasswordError ? 'true' : undefined}
                />
              </label>
              {setPasswordError && <p className="ds-field-error" role="alert">{setPasswordError}</p>}
              <div className="settings-modal__actions">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={setPasswordLoading}
                  disabled={
                    Boolean(passwordRuleError(setPasswordNew))
                    || setPasswordNew !== setPasswordConfirm
                  }
                >
                  Enregistrer
                </Button>
                <Button type="button" variant="tertiary" size="sm" onClick={() => setSetPasswordOpen(false)}>
                  Annuler
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirmer'}
        confirmVariant="danger"
        onCancel={closeConfirm}
        onConfirm={() => {
          const action = pendingConfirm?.onConfirm;
          setPendingConfirm(null);
          action?.();
        }}
      />
    </div>
  );
}
