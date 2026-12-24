import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, Suspense } from 'react';
import DOMPurify from 'dompurify';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  apiGet,
  clearApiOutageCooldown,
  apiPost,
  apiPostStream,
  apiPatch,
  apiPut,
  apiPostBlob,
  apiPostFormData,
  getDownloadPermissionHint,
  prepareAppleDownloadWindow,
  saveBlobWithPreferredMethod,
  setAuthToken,
  setUnauthorizedCallback,
  trackEvent,
} from './api';
import { ensureAnalyticsFirstTouch, getStoredAttribution } from './analyticsSession';
import { consumePlanIntentIfPro, maybeEmitSignUpForSession, wantsProCheckout } from '../public/signupAttribution.js';
import { maybeEmitProductLogin, clearProductLoginSent } from './lib/productLogin.js';
import { setBetaModeUser } from './lib/betaMode.js';
import { resetTemplateOptionsToDefaults } from './lib/templateOptionsSchema.js';
import { useViewAnalytics } from './useViewAnalytics';
import { supabase } from './lib/supabase';
import { isLinkedInSyncRefusal, isLinkedInSyncReturn } from './lib/linkedinSync.js';
import { supabaseConfigMessage } from './lib/userFacingError.js';
import { fetchAuthSessionWithTimeout } from './lib/supabaseAuthSession';
import { analyticsAttrs } from './lib/analyticsAttrs.js';
import { ADAPT_PLAN_TIMEOUT_MS, ADAPT_RUN_TIMEOUT_MS } from './lib/fetchWithDeadline.js';
import CvChatComposer from './components/CvChatComposer.jsx';
import SupportTicketsAdmin from './components/SupportTicketsAdmin.jsx';
import AuthForm, { AuthLayout } from './components/AuthForm';
import { authModeFromPath } from './lib/authPaths.js';
import { consumeAuthCallback, decidePublicEntry, hasPendingAuthCallback, isPublicEntryPath, loginNavOptions } from './lib/publicEntry.js';
import AppTopbar, { AppMobileTabbar } from './components/AppTopbar';
import CompanyLogo from './components/CompanyLogo';
import CandidatureBoardCard from './components/CandidatureBoardCard';
import Button from './components/ui/Button.jsx';
import UpgradeScreen from './components/UpgradeScreen.jsx';
import Input from './components/ui/Input.jsx';
import PasswordInput from './components/ui/PasswordInput.jsx';
import { passwordRuleError, PASSWORD_MIN_LENGTH, PASSWORD_RULE_HINT } from './lib/passwordRule.js';
import AdaptLanguageChoiceDialog from './components/ui/AdaptLanguageChoiceDialog.jsx';
import ConfirmDialog from './components/ui/ConfirmDialog.jsx';
import InterviewFields from './components/InterviewFields.jsx';
import Combobox from './components/ui/Combobox.jsx';
import PageHeader from './components/ui/PageHeader.jsx';
import { EMPTY_INTERVIEW, getInterviewStageOptions } from './lib/interviews.js';
import { CONTACT_EMAIL, STORAGE_EXPORT_ATS_BLOCK_SNOOZE, STORAGE_PRE_EXPORT_TEMPLATE_OPTIONS_DONE, STORAGE_PDF_EXPORT_FILENAME_PATTERN, STATUT_LABELS, KANBAN_COLUMNS, MAX_BULLETS_PER_EXPERIENCE, getExportFolderName } from './constants';
import { buildAdaptedPdfFilename } from './lib/pdfExportFilename';
import { getPdfSaveStartInDirectoryHandle } from './lib/pdfExportStartDirIdb';
import { HiDocumentText, HiArrowDownTray, HiClipboardDocumentList, HiPencilSquare, HiCheck, HiSwatch, HiChevronDown, HiChevronUp, HiPlus, HiArrowPath, HiArrowUturnLeft, HiArrowLeft, HiPhoto } from 'react-icons/hi2';
import ChatAttachMenu from './components/ChatAttachMenu.jsx';
import './styles/chat-attach.css';
import { lazyWithChunkReload } from './lib/lazyChunkReload';
import { APP_DEFAULT_ROUTE, APP_ROUTES, accountRedirectFor, appTitleFor, getViewFromPathname, isKnownAppPathname, isMobileReadyAppPathname } from './lib/appRoutes';
import { shouldShowCguGate } from './lib/cguGate.js';
import { useIsMobileViewport } from './lib/useIsMobileViewport.js';
import AccountTabs from './components/AccountTabs.jsx';
import {
  ADAPT_CONTEXT_MAX_FILES,
  adaptContextFileError,
} from './lib/adaptContextDocs.js';
import { syncRobotsMeta } from './lib/seoHead';
import './App.css';
import './styles/TemplatePicker.css';
import './styles/GuidedTour.css';
import { adaptLanguagePreviewCopy, shouldPromptLanguageChoice, withAdaptLanguageNotice } from './lib/adaptLanguageNotice.js';
import {
  clearAdaptLanguagePreference,
  getAdaptLanguagePreference,
  resolveAdaptLanguageAutoChoice,
  setAdaptLanguagePreference,
} from './lib/adaptLanguagePreference.js';
import { localizationSourceFingerprint } from './lib/localizationSourceFingerprint.js';
import { DESISTEMENT_RAISON, GOAL_PERIOD_LABELS, getRefusRaisonOptions, computeApplicationMetrics, countSentInGoalPeriod, isApplicationToFollowUp } from './lib/applicationStats.js';
import { applyA4PageFramesToDocument, syncCvPreviewIframeHeight } from './lib/cvPreviewA4Pages';
import {
  betaCanvasRenderFieldsForCv,
  hasUsableBetaCanvasLayout,
  isBetaCanvasTemplateId,
  withBetaCanvasTemplate,
} from './lib/betaCanvasTemplate.js';
import BetaCvLivePreview from './components/editor/BetaCvLivePreview.jsx';
import DocxExportNoticeModal from './components/editor/DocxExportNoticeModal.jsx';
import { dismissDocxFidelityNotice, isDocxFidelityNoticeDismissed } from './lib/canvasExportFormats.js';
import { profileTooEmptyToAdapt } from './lib/profileAdaptReady.js';

const ProfileView = lazyWithChunkReload(() => import('./components/editor/ProfileViewSwitcher'));
const SettingsView = lazyWithChunkReload(() => import('./components/SettingsView'));
const NotFoundPage = lazyWithChunkReload(() => import('./components/NotFoundPage'));
const LandingPage = lazyWithChunkReload(() => import('./components/LandingPage'));
const LegalPages = lazyWithChunkReload(() => import('./components/LegalPages'));
const CguUpdateGate = lazyWithChunkReload(() => import('./components/CguUpdateGate'));
const AtsPage = lazyWithChunkReload(() => import('./components/AtsPage'));
const ArticlesPages = lazyWithChunkReload(() => import('./components/ArticlesPages'));
const FaqPage = lazyWithChunkReload(() => import('./components/FaqPage'));
const OnboardingWizard = lazyWithChunkReload(() => import('./components/OnboardingWizard'));
const CvEditablePreview = lazyWithChunkReload(() => import('./components/CvEditablePreview'));
const ApplicationDetailModal = lazyWithChunkReload(() => import('./components/ApplicationDetailModal'));
const TemplatePicker = lazyWithChunkReload(() => import('./components/TemplatePicker'));
const GuidedTour = lazyWithChunkReload(() => import('./components/GuidedTour'));
const SupportHighlight = lazyWithChunkReload(() => import('./components/SupportHighlight'));
const MonitoringDashboard = lazyWithChunkReload(() => import('./components/MonitoringDashboard'));
const CustomerJourneys = lazyWithChunkReload(() => import('./components/CustomerJourneys'));

function shouldShowExportAtsBlockModal() {
  try {
    const until = parseInt(localStorage.getItem(STORAGE_EXPORT_ATS_BLOCK_SNOOZE) || '0', 10);
    if (!Number.isFinite(until) || until <= 0) return true;
    return Date.now() >= until;
  } catch {
    return true;
  }
}

function shouldShowPreExportTemplateOptions() {
  try {
    return localStorage.getItem(STORAGE_PRE_EXPORT_TEMPLATE_OPTIONS_DONE) !== '1';
  } catch {
    return false;
  }
}

/** Seuil de confiance sur le nom d'entreprise déduit de la fiche : en dessous, modale avant export PDF. */
const EXPORT_ENTREPRISE_CONFIDENCE_OK = 0.62;

/** URL logo entreprise (Clearbit, open source). Fallback: pas d’image. */

/** Affiche le logo entreprise ou l’initiale (style app bancaire). */

const TPL_FONT_SAFE = { 'Plus Jakarta Sans': "'Plus Jakarta Sans', Arial, sans-serif", 'Inter': "'Inter', Arial, sans-serif", 'Georgia': "Georgia, 'Times New Roman', serif" };

/** Évite de rappeler render-html à chaque pas de curseur (réglages template). */
const TEMPLATE_PREVIEW_DEBOUNCE_MS = 150;
const REGENERATE_FREE_CAP_MESSAGE = 'Tu as utilisé tes 3 relances gratuites pour cette offre. Avec le plan Pro, tu relances ton CV autant de fois que tu veux.';
const ADAPT_STOPPED_MESSAGE = 'Adaptation arrêtée. Elle n’a pas été comptée : tu peux la relancer quand tu veux.';
const ADAPT_PLAN_STORAGE_PREFIX = 'cv_bot_adapt_plan_id_';
const ADAPT_DRAFT_STORAGE_PREFIX = 'cv_bot_adapt_draft_';

function MfaChallengeScreen({ onSuccess }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (code.length !== 6) return;
    setLoading(true);
    try {
      const { data: factorsData, error: factorsErr } = await supabase.auth.mfa.listFactors();
      if (factorsErr) throw factorsErr;
      const totpFactor = factorsData?.totp?.[0];
      if (!totpFactor) throw new Error('Aucun facteur TOTP.');
      const { data: challengeData, error: chErr } = await supabase.auth.mfa.challenge({ factorId: totpFactor.id });
      if (chErr) throw chErr;
      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challengeData.id,
        code: code.trim(),
      });
      if (verifyErr) throw verifyErr;
      onSuccess();
    } catch (err) {
      setError(err?.message || 'Code invalide. Réessaie.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="login-screen">
      <div className="login-screen-card">
        <img src="/favicon.svg" alt="AxeL Job" className="login-screen-logo" />
        <h1>Vérification en deux étapes</h1>
        <p className="login-screen-intro">Entre le code à 6 chiffres de ton application authentificatrice.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <Input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              if (error) setError('');
            }}
            className="auth-input"
            autoComplete="one-time-code"
            invalid={Boolean(error)}
          />
          {error ? <p className="ds-field-error" role="alert">{error}</p> : null}
          <Button type="submit" variant="primary" className="auth-submit" disabled={loading || code.length !== 6} loading={loading}>
            {loading ? '…' : 'Vérifier'}
          </Button>
        </form>
      </div>
    </div>
  );
}

function RecoveryPasswordForm({ onDone }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState(null);
  const setFieldError = (field, message) => {
    setInvalidField(field);
    setError(message);
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInvalidField(null);
    if (passwordRuleError(password)) {
      // Le message de règle sous le champ dit déjà ce qui manque.
      setInvalidField('password');
      return;
    }
    if (password !== confirm) {
      setFieldError('confirm', 'Les deux mots de passe ne correspondent pas.');
      return;
    }
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      onDone();
    } catch (err) {
      setFieldError('password', err.message || 'Impossible de mettre à jour le mot de passe.');
    } finally {
      setLoading(false);
    }
  };
  const ruleMessage = password || invalidField === 'password' ? passwordRuleError(password) : '';
  return (
    <div className="login-screen">
      <div className="login-screen-card">
        <img src="/favicon.svg" alt="AxeL Job" className="login-screen-logo" />
        <h1>Nouveau mot de passe</h1>
        <p className="login-screen-intro">Choisis un nouveau mot de passe pour ton compte.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <PasswordInput
            placeholder="Nouveau mot de passe"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (invalidField === 'password') {
                setError('');
                setInvalidField(null);
              }
            }}
            className="auth-input"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            invalid={invalidField === 'password' || Boolean(ruleMessage)}
            aria-describedby="recovery-password-rule"
          />
          <p
            className={ruleMessage ? 'ds-field-error' : 'auth-field-hint'}
            id="recovery-password-rule"
            aria-live="polite"
          >
            {ruleMessage || PASSWORD_RULE_HINT}
          </p>
          <PasswordInput
            placeholder="Confirmer le mot de passe"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (invalidField === 'confirm') {
                setError('');
                setInvalidField(null);
              }
            }}
            className="auth-input"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            invalid={invalidField === 'confirm'}
          />
          {error ? <p className="ds-field-error" role="alert">{error}</p> : null}
          <Button type="submit" variant="primary" className="auth-submit" disabled={loading} loading={loading}>
            {loading ? '…' : 'Définir le mot de passe'}
          </Button>
        </form>
      </div>
    </div>
  );
}

function CvEditPanel({ cv, onSave, onClose }) {
  const [edited, setEdited] = useState(() => ({
    ...cv,
    experiences: (cv.experiences || []).map((e) => {
      const b = e.bullet_points || [];
      return { ...e, bullet_points: [b[0] || '', b[1] || '', b[2] || ''] };
    }),
  }));
  const update = (path, value) => {
    if (path.startsWith('experiences.')) {
      const parts = path.split('.');
      const idx = parseInt(parts[1], 10);
      const field = parts[2];
      if (field === 'bullet_points') {
        setEdited((prev) => {
          const next = [...(prev.experiences || [])];
          next[idx] = { ...next[idx], bullet_points: value };
          return { ...prev, experiences: next };
        });
        return;
      }
    }
    setEdited((prev) => ({ ...prev, [path]: value }));
  };
  const handleSave = () => {
    const out = { ...edited };
    out.experiences = (edited.experiences || []).map((e) => ({
      ...e,
      bullet_points: (e.bullet_points || []).filter((b) => (b || '').trim()).slice(0, MAX_BULLETS_PER_EXPERIENCE),
    }));
    onSave(out);
  };
  const setExpBullet = (expIndex, bulletIndex, value) => {
    setEdited((prev) => {
      const next = [...(prev.experiences || [])];
      const bullets = [...(next[expIndex].bullet_points || ['', '', ''])];
      bullets[bulletIndex] = value;
      next[expIndex] = { ...next[expIndex], bullet_points: bullets };
      return { ...prev, experiences: next };
    });
  };
  return (
    <div className="application-detail-overlay cv-edit-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="cv-edit-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cv-edit-header">
          <h3>Modifier le texte du CV</h3>
          <button type="button" className="btn-close-detail" onClick={onClose} aria-label="Fermer">×</button>
        </div>
        <div className="cv-edit-body">
          <label className="input-label">Titre professionnel</label>
          <Input type="text" value={edited.titre_professionnel || ''} onChange={(e) => update('titre_professionnel', e.target.value)} />
          <label className="input-label">Résumé / Accroche</label>
          <textarea className="input-field" rows={4} value={edited.resume || ''} onChange={(e) => update('resume', e.target.value)} />
          {(edited.experiences || []).map((exp, i) => (
            <div key={exp.id || i} className="cv-edit-exp">
              <span className="cv-edit-exp-title">{exp.poste || exp.entreprise || `Expérience ${i + 1}`}</span>
              {(exp.bullet_points || ['', '', '']).slice(0, MAX_BULLETS_PER_EXPERIENCE).map((b, j) => (
                <textarea key={j} className="input-field" rows={2} value={b} onChange={(e) => setExpBullet(i, j, e.target.value)} placeholder={`Point ${j + 1}`} />
              ))}
            </div>
          ))}
        </div>
        <div className="cv-edit-actions">
          <Button type="button" variant="primary" onClick={handleSave}>Enregistrer les modifications</Button>
          <Button type="button" variant="secondary" onClick={onClose}>Annuler</Button>
        </div>
      </div>
    </div>
  );
}

/** Étapes complètes du tutoriel (référence unique). */
const TOUR_STEPS_ALL = [
  {
    selector: '.cv-chat-composer',
    title: 'Colle une offre d\'emploi',
    content: 'C\'est ici que tout commence. Colle la fiche de poste et l\'IA adapte ton CV automatiquement.',
    position: 'top',
  },
  {
    selector: '.tpl-btn-open-modal',
    title: 'Choisis ton modèle',
    content: 'Ouvre « Modèle » pour choisir le modèle de CV (classique, moderne, etc.). Ici, avec ton CV.',
    position: 'bottom',
    // Sur téléphone, l'aperçu est en plein écran : le tour l'ouvre avec le CV de la personne.
    preview: true,
  },
  {
    selector: '.tpl-gear',
    title: 'Réglages du CV',
    content: 'La roue dentée ouvre les réglages : couleurs, police, photo sur le CV, densité du texte et options d’affichage. Tout se met à jour en direct sur l’aperçu.',
    position: 'bottom',
    preview: true,
  },
  {
    selector: '.cv-chat-preview',
    title: 'Aperçu en direct',
    content: 'Ton CV mis à jour s\'affiche ici. Tu peux cliquer sur le texte pour le modifier directement.',
    position: 'left',
    preview: true,
  },
  {
    id: 'preview-ai-highlight',
    selector: '.preview-wrap',
    title: 'Les changements en vert',
    content: 'Quand l’IA adapte ton CV, les mots et phrases modifiés sont surlignés en vert (comme dans l’aperçu ci-contre). C’est le même rendu que après une vraie adaptation.',
    position: 'left',
    preview: true,
  },
  {
    selector: '[href="/app/candidatures"]',
    title: 'Suis tes candidatures',
    content: 'Chaque CV adapté crée une candidature. Retrouve-les toutes ici avec le suivi.',
    position: 'bottom',
  },
  {
    selector: '[href="/app/profil"]',
    title: 'Ton profil de base',
    content: 'Complète ton profil une fois, et il servira de base pour toutes tes adaptations.',
    position: 'bottom',
  },
];

/** Phase 1 (après onboarding) : étapes 1, 2 et 5 du parcours complet. */
const TOUR_STEPS_PHASE1 = [TOUR_STEPS_ALL[0], TOUR_STEPS_ALL[1], TOUR_STEPS_ALL[4]];

/** Phase 2 (première adaptation, chargement IA) : étapes 3, 6 et 7. */
const TOUR_STEPS_PHASE2 = [TOUR_STEPS_ALL[2], TOUR_STEPS_ALL[5], TOUR_STEPS_ALL[6]];

const TOUR_STEP_PREVIEW_AI_HIGHLIGHT = 'preview-ai-highlight';

/**
 * Téléphone (AXE-1511) : l'aperçu ne s'affiche pas à côté du chat, il s'ouvre en plein écran depuis
 * la bulle du CV. Phase 1 : offre, aperçu (exemple vert lisible), modèle, Personnaliser, téléchargement.
 */
const TOUR_STEPS_MOBILE_PHASE1 = [
  {
    selector: '.cv-chat-composer',
    title: 'Colle une offre d\'emploi',
    content: 'Colle ici l\'annonce (le texte ou le lien) et envoie : l\'IA adapte ton CV à ce poste.',
    position: 'top',
  },
  {
    id: TOUR_STEP_PREVIEW_AI_HIGHLIGHT,
    selector: '.tour-cv-excerpt',
    title: 'Ton CV en plein écran',
    content: 'Une fois adapté, ton CV s\'ouvre en plein écran. Ce que l\'IA a changé est surligné en vert, comme ici avec ton profil.',
    position: 'bottom',
    preview: true,
  },
  {
    selector: '.tpl-btn-open-modal',
    title: 'Choisis ton modèle',
    content: '« Modèle » change la mise en page de ton CV (classique, moderne, etc.).',
    position: 'bottom',
    preview: true,
  },
  {
    selector: '.tpl-gear',
    title: 'Personnalise-le',
    content: '« Couleurs » ouvre la personnalisation : couleurs, police, photo et densité du texte.',
    position: 'bottom',
    preview: true,
  },
  {
    selector: '.cv-chat-preview .tpl-btn-bar-extra',
    title: 'Télécharge ton CV',
    content: 'Ce bouton télécharge ton CV en PDF. Après une adaptation, « Télécharger le PDF » est sous l\'aperçu.',
    position: 'bottom',
    preview: true,
  },
];

/** Téléphone, phase 2 (après la 1re adaptation) : la bulle du CV dans le chat, puis candidatures et profil. */
const TOUR_STEPS_MOBILE_PHASE2 = [
  {
    selector: '.cv-chat-cv-file',
    title: 'Ton CV adapté est prêt',
    content: 'Touche cette bulle pour ouvrir ton CV en plein écran : le relire, changer de modèle, le télécharger.',
    position: 'top',
  },
  TOUR_STEPS_ALL[5],
  TOUR_STEPS_ALL[6],
];

/** Extrait lisible du CV de la personne, surligné en vert (le CV entier réduit à l'écran du téléphone est illisible). */
function TourCvExcerpt({ cv }) {
  const base = hasProfilMinContent(cv) ? cv : TOUR_STATIC_DEMO_BASE_CV;
  const name = [base.prenom, base.nom].filter((v) => (v || '').trim()).join(' ');
  const title = (base.titre_professionnel || '').trim();
  const exp = (base.experiences || [])[0];
  const bullet = (exp?.bullet_points || []).find((b) => (b || '').trim());
  return (
    <div className="tour-cv-excerpt">
      {name && <p className="tour-cv-excerpt-name">{name}</p>}
      <p className="tour-cv-excerpt-title">
        {title ? <>{title} <mark className="tour-cv-changed">· aligné sur l&apos;offre</mark></> : <mark className="tour-cv-changed">Profil ciblé pour le poste</mark>}
      </p>
      {exp && (
        <>
          <p className="tour-cv-excerpt-exp">{[exp.poste, exp.entreprise].filter((v) => (v || '').trim()).join(' · ')}</p>
          <p className="tour-cv-excerpt-bullet">
            {bullet ? <>{bullet} <mark className="tour-cv-changed">avec les résultats mis en avant pour l&apos;offre</mark></> : <mark className="tour-cv-changed">Réalisations reformulées pour correspondre au poste</mark>}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Écran vide d'« Adapter mon CV » (AXE-1572) : annonces fictives, sans entreprise réelle, pour essayer en un clic.
 * Le clic remplit seulement le champ : rien n'est envoyé sans « Entrée ».
 */
const EXEMPLES_ANNONCES = [
  {
    label: 'Chargé·e de communication',
    text: "Chargé·e de communication (CDI, Lyon)\nPME du secteur culturel. Missions : réseaux sociaux, newsletter, relations presse, organisation d'événements. Profil : 2 ans d'expérience, aisance rédactionnelle, Canva et suite Adobe appréciés.",
  },
  {
    label: 'Développeur·se web React',
    text: 'Développeur·se web React (CDI, télétravail partiel)\nÉquipe produit de 8 personnes. Missions : nouvelles fonctionnalités en React et TypeScript, tests, revue de code. Profil : 3 ans d’expérience, API REST, Git, goût du travail en équipe.',
  },
  {
    label: 'Assistant·e commercial·e',
    text: 'Assistant·e commercial·e (alternance, Paris)\nService ventes d’une entreprise de distribution. Missions : devis, suivi des commandes, relation client par téléphone et e-mail, mise à jour du CRM. Profil : Bac+2 en cours, rigueur, Excel.',
  },
];

/** Aperçu démo vert instantané (pas d’appel API) si le profil est encore vide à l’étape 3 du tutoriel. */
const TOUR_INSTANT_GREEN_DEMO_HTML = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<link rel="stylesheet" href="/ds-tokens.css"/>
<style>
  body{font-family:Plus Jakarta Sans,system-ui,sans-serif;padding:1.5rem;max-width:520px;margin:0 auto;background:var(--ds-color-bg-subtle);color:var(--ds-color-text-default);line-height:1.55;font-size:15px;}
  .fake-h{font-size:1.05rem;font-weight:700;margin:0 0 0.75rem;}
  .fake-p{margin:0.4rem 0;font-size:0.88rem;color:var(--ds-color-text-muted);}
  .cv-changed{background:rgba(34,197,94,0.38);padding:0 3px;border-radius:3px;}
</style></head><body>
  <p class="fake-h">Exemple : surlignage vert</p>
  <p class="fake-p">Après une vraie annonce, les passages <span class="cv-changed">adaptés par l’IA</span> apparaissent en vert dans ton CV.</p>
  <p class="fake-p">Ceci est une <span class="cv-changed">démo immédiate</span> - dès que ton CV est importé, l’aperçu utilisera tes données.</p>
</body></html>`;

/** Profil minimal pour afficher une démo surlignée sans adaptation en cours */
function hasProfilMinContent(cv) {
  if (!cv || typeof cv !== 'object') return false;
  if ((cv.titre_professionnel || '').trim()) return true;
  if ((cv.resume || '').trim()) return true;
  return (cv.experiences || []).some((e) =>
    (e?.poste || '').trim()
    || (e?.entreprise || '').trim()
    || (e?.bullet_points || []).some((b) => (b || '').trim()),
  );
}

/** Copie légèrement modifiée du profil pour générer des <span class="cv-changed"> via l’API */
function buildTourDemoAdaptedFromBase(base) {
  const cv = JSON.parse(JSON.stringify(base));
  const t = (cv.titre_professionnel || '').trim();
  cv.titre_professionnel = t ? `${t} · aligné sur l’offre` : 'Profil ciblé pour le poste';
  const r = (cv.resume || '').trim();
  cv.resume = r ? `${r}\nFormulations et mots-clés ajustés selon l’annonce.` : 'Synthèse adaptée aux exigences du poste visé.';
  const exps = cv.experiences || [];
  if (exps.length > 0 && exps[0]) {
    const exp = { ...exps[0] };
    const bullets = [...(exp.bullet_points || [])];
    if (bullets.length > 0 && (bullets[0] || '').trim()) {
      bullets[0] = `${(bullets[0] || '').trim()} - impact et résultats mis en avant pour l’offre.`;
    } else {
      bullets[0] = 'Réalisations reformulées pour correspondre au poste.';
    }
    exp.bullet_points = bullets;
    cv.experiences = [exp, ...exps.slice(1)];
  }
  return cv;
}

const TOUR_STATIC_DEMO_BASE_CV = {
  prenom: 'Camille',
  nom: 'Renard',
  email: '',
  telephone: '',
  linkedin: '',
  ville: 'Lyon',
  titre_professionnel: 'Chef de projet IT',
  resume: 'Gestion de projets digitaux et coordination d\'équipes interfonctionnelles.',
  photo_url: '',
  experiences: [
    {
      id: 'exp_tour_demo',
      poste: 'Chef de projet',
      entreprise: 'Numérix',
      secteur: '',
      date_debut: '2021',
      date_fin: '',
      lieu: '',
      contexte: '',
      bullet_points: [
        'Pilotage de projets web et applications métier',
        'Animation des rituels agiles',
      ],
      mots_cles: [],
      clients: '',
    },
  ],
  formations: [],
  certifications: [],
  competences: { techniques: ['Agile', 'Jira'], logiciels: [], langues: [], autres: [] },
  projets: [],
};

const TOUR_STATIC_DEMO_ADAPTED_CV = {
  ...TOUR_STATIC_DEMO_BASE_CV,
  titre_professionnel: 'Chef de projet IT - delivery & produit SaaS',
  resume:
    'Gestion de projets digitaux et coordination d\'équipes interfonctionnelles.\nMots-clés et livrables alignés sur le poste visé.',
  experiences: [
    {
      ...TOUR_STATIC_DEMO_BASE_CV.experiences[0],
      bullet_points: [
        'Pilotage de projets web et apps métier avec indicateurs utilisateurs',
        'Animation des rituels agiles (backlog priorisé)',
      ],
    },
  ],
};

/** Sujets Support : au clic, on ouvre la page et on affiche un spotlight + bulle sur l’élément concerné. */
const SUPPORT_TOPICS = [
  {
    id: 'adapter-cv',
    route: '/app/cv',
    selector: '.cv-chat-composer',
    title: 'Adapter mon CV à une offre',
    description: 'Colle l\'annonce dans « Adapter mon CV », envoie. L\'IA adapte ton CV. Tu peux affiner par message ou modifier le texte à la main.',
    bubbleTitle: 'Colle une offre ici',
    bubbleContent: 'C\'est ici que tout commence. Colle la fiche de poste et envoie : l\'IA adapte ton CV. Tu pourras affiner par message ou modifier le texte à la main.',
    position: 'top',
    icon: HiDocumentText,
  },
  {
    id: 'exporter-pdf',
    route: '/app/cv',
    selector: '.cv-chat-preview',
    title: 'Exporter en PDF',
    description: 'Après adaptation, utilise « Télécharger le PDF » dans la zone d\'export. Tu peux renseigner entreprise et intitulé pour le nom du fichier.',
    bubbleTitle: 'Zone d\'export',
    bubbleContent: 'Après avoir adapté ton CV, la zone d\'export avec le bouton « Télécharger le PDF » apparaît juste en dessous de l\'aperçu. Tu peux renseigner entreprise et intitulé pour le nom du fichier.',
    position: 'left',
    icon: HiArrowDownTray,
    // Téléphone : l'aperçu s'ouvre en plein écran, on montre le bouton d'export.
    mobile: {
      selector: '.cv-chat-preview .tpl-btn-bar-extra',
      bubbleContent: 'Après avoir adapté ton CV, ouvre-le depuis la bulle du chat : ce bouton télécharge le PDF. Tu peux renseigner entreprise et intitulé pour le nom du fichier.',
      position: 'bottom',
      preview: true,
    },
  },
  {
    id: 'suivre-candidatures',
    route: '/app/candidatures',
    selector: '.applications-empty-state, .kanban-board, .candidatures-list-mobile',
    title: 'Suivre mes candidatures',
    description: 'Les candidatures sont dans « Mes candidatures ». Glisse les cartes pour changer le statut (à postuler, envoyée, entretien, refus…).',
    bubbleTitle: 'Suivi des candidatures',
    bubbleContent: 'Les candidatures s\'affichent ici. Glisse les cartes entre les colonnes pour changer le statut (à postuler, envoyée, entretien, refus…).',
    position: 'top',
    icon: HiClipboardDocumentList,
    mobile: {
      bubbleContent: 'Tes candidatures s\'affichent ici, rangées par statut. Change le statut depuis chaque candidature (à postuler, envoyée, entretien, refus…).',
    },
  },
  {
    id: 'modifier-texte-cv',
    route: '/app/cv',
    selector: '.cv-chat-preview',
    title: 'Modifier le texte du CV',
    description: 'En vue « Modifié », clique sur n\'importe quel texte dans l\'aperçu pour l\'éditer directement. Les changements sont pris en compte à la sortie du champ.',
    bubbleTitle: 'Édition directe',
    bubbleContent: 'En vue « Modifié », clique sur n\'importe quel texte dans l\'aperçu pour l\'éditer directement. Les changements sont pris en compte à la sortie du champ.',
    position: 'left',
    icon: HiPencilSquare,
    mobile: {
      selector: '.cv-chat-preview .preview-wrap',
      bubbleContent: 'Ouvre ton CV depuis la bulle du chat. En vue « Modifié », touche un texte de l\'aperçu pour le modifier ; c\'est pris en compte quand tu en sors.',
      position: 'top',
      preview: true,
    },
  },
  {
    id: 'personnaliser-couleurs',
    route: '/app/cv',
    selector: '.tpl-options-modal',
    title: 'Personnaliser les couleurs et la police',
    description: 'Panneau à gauche, aperçu du CV à droite : tu règles en direct sans valider. Préréglages ou couleur au choix (nuancier complet).',
    bubbleTitle: 'Personnalisation + aperçu',
    bubbleContent: 'À gauche : en-tête, sidebar, accent, police, photo, ATS, typo. À droite : l’aperçu se met à jour tout de suite. Tu peux aussi choisir une couleur exacte via « Couleur au choix ».',
    position: 'left',
    icon: HiSwatch,
    openTemplateOptions: true,
    mobile: {
      selector: '.tpl-options-modal-header',
      bubbleTitle: 'Personnalisation',
      bubbleContent: 'En-tête, accent, police, photo, densité : tout se règle dans cette fenêtre. Sur téléphone, le résultat se voit en la fermant.',
      position: 'bottom',
    },
  },
];

function SupportTicketSection() {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [ticketEmail, setTicketEmail] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiPost('/api/support-ticket', { subject: subject.trim(), message: message.trim() });
      setSuccess(true);
      setTicketEmail(data.email || '');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err?.message || 'Envoi impossible.');
    } finally {
      setLoading(false);
    }
  };

  const sendAnother = () => {
    setSuccess(false);
    setTicketEmail('');
  };

  return (
    <section className="support-form-block">
      <h2 className="ds-heading-sm">Ouvrir un ticket</h2>
      {success ? (
        <div className="support-ticket-done">
          <p className="ds-body-md support-ticket-success" role="status">
            Ticket envoyé. Tu recevras une réponse par email à <strong>{ticketEmail}</strong>.
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={sendAnother}>
            Envoyer un autre ticket
          </Button>
        </div>
      ) : (
        <>
          <p className="ds-body-md support-form-lead">
            Décris ton problème ou ta question. La réponse part sur l&apos;email de ton compte.
          </p>
          <form onSubmit={handleSubmit} className="support-ticket-form">
            <div className="support-ticket-field">
              <label className="ds-field-label" htmlFor="support-ticket-subject">Sujet</label>
              <input
                id="support-ticket-subject"
                type="text"
                className="ds-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={200}
                required
              />
            </div>
            <div className="support-ticket-field">
              <label className="ds-field-label" htmlFor="support-ticket-message">Message</label>
              <textarea
                id="support-ticket-message"
                className="ds-input support-ticket-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={8000}
                required
              />
            </div>
            {error && <p className="ds-field-error" role="alert">{error}</p>}
            <Button type="submit" variant="primary" size="sm" disabled={loading} loading={loading} {...analyticsAttrs('support-ticket-cta-submit', 'ticket', 'primary', 'cta')}>
              {loading ? 'Envoi…' : 'Envoyer le ticket'}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}

function SupportReplySection() {
  const [toEmail, setToEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiPost('/api/support-reply', { to_email: toEmail.trim(), message: message.trim() });
      setSuccess(true);
      setToEmail('');
      setMessage('');
    } catch (err) {
      setError(err?.message || 'Envoi impossible.');
    } finally {
      setLoading(false);
    }
  };

  const sendAnother = () => {
    setSuccess(false);
  };

  return (
    <section className="support-form-block">
      <h2 className="ds-heading-sm">Répondre à un utilisateur</h2>
      {success ? (
        <div className="support-ticket-done">
          <p className="ds-body-md support-ticket-success" role="status">Message envoyé.</p>
          <Button type="button" variant="secondary" size="sm" onClick={sendAnother}>
            Nouvelle réponse
          </Button>
        </div>
      ) : (
        <>
          <p className="ds-body-md support-form-lead">
            Le message part depuis l&apos;adresse support vers cet email.
          </p>
          <form onSubmit={handleSubmit} className="support-ticket-form">
            <div className="support-ticket-field">
              <label className="ds-field-label" htmlFor="support-reply-email">Email</label>
              <input
                id="support-reply-email"
                type="email"
                className="ds-input"
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                maxLength={320}
                required
              />
            </div>
            <div className="support-ticket-field">
              <label className="ds-field-label" htmlFor="support-reply-message">Message</label>
              <textarea
                id="support-reply-message"
                className="ds-input support-ticket-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={8000}
                required
              />
            </div>
            {error && <p className="ds-field-error" role="alert">{error}</p>}
            <Button type="submit" variant="primary" size="sm" disabled={loading} loading={loading}>
              {loading ? 'Envoi…' : 'Envoyer'}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}

const marketingSuspenseFallback = (
  <div className="app-shell" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <span aria-hidden>Chargement…</span>
  </div>
);

function renderPublicMarketingPage(pathname, navigate) {
  if (pathname === '/mentions-legales' || pathname === '/confidentialite' || pathname === '/cgu') {
    return (
      <Suspense fallback={marketingSuspenseFallback}>
        <LegalPages page={pathname.slice(1)} onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  if (pathname === '/ats') {
    return (
      <Suspense fallback={marketingSuspenseFallback}>
        <AtsPage onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  if (
    pathname === '/score-ats' ||
    pathname === '/modeles-cv' ||
    pathname === '/guide-cv' ||
    pathname === '/erreurs-cv' ||
    pathname === '/cv-par-metier' ||
    pathname === '/ats-en-france' ||
    pathname === '/lettre-de-motivation' ||
    pathname === '/cv-reconversion-sans-experience' ||
    pathname === '/cv-adapte-chaque-offre' ||
    pathname === '/a-propos'
  ) {
    return (
      <Suspense fallback={marketingSuspenseFallback}>
        <ArticlesPages slug={pathname.slice(1)} onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  if (pathname === '/faq') {
    return (
      <Suspense fallback={marketingSuspenseFallback}>
        <FaqPage onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  return null;
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const view = getViewFromPathname(pathname);
  const analyticsView = pathname.startsWith('/app') ? view : null;
  const isCvView = view === 'cv';
  const [annonce, setAnnonce] = useState('');
  const [contextFiles, setContextFiles] = useState([]);
  const [contextDocMeta, setContextDocMeta] = useState([]);
  const [documentsContext, setDocumentsContext] = useState('');
  const [contextDocError, setContextDocError] = useState('');
  const [contextDocStatus, setContextDocStatus] = useState('');
  const [lastAdaptedCv, setLastAdaptedCv] = useState(null);
  const lastAdaptedCvRef = useRef(null);
  const sawNoSessionRef = useRef(false);
  lastAdaptedCvRef.current = lastAdaptedCv;
  const [lastBaseCv, setLastBaseCv] = useState(null);
  /** URL photo fraîche (GET /api/cv) pour la preview CV, évite URL signée expirée */
  const [freshPreviewPhotoUrl, setFreshPreviewPhotoUrl] = useState(undefined);
  const [lastAdaptationId, setLastAdaptationId] = useState(null);
  const [lastSelectionA4, setLastSelectionA4] = useState(null);
  const [previewVariant, setPreviewVariant] = useState('modified');
  const [originalPreviewHtml, setOriginalPreviewHtml] = useState('');
  const [modifiedPreviewHtml, setModifiedPreviewHtml] = useState('');
  /** HTML du dernier rendu passé par setPreviewHtml (aperçu sans CV adapté, ex. GET /api/cv/preview) */
  const [previewHtmlFallback, setPreviewHtmlFallback] = useState('');
  /** Faux tant que l'iframe de l'aperçu n'a reçu aucun HTML : page A4 en squelette (AXE-1572). */
  const [previewFrameReady, setPreviewFrameReady] = useState(false);
  const [rapport, setRapport] = useState(null);
  const [rapportBefore, setRapportBefore] = useState(null);
  const [error, setError] = useState('');
  const [exportBlockVisible, setExportBlockVisible] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [docxExporting, setDocxExporting] = useState(false);
  const [docxNoticeOpen, setDocxNoticeOpen] = useState(false);
  const [entrepriseNom, setEntrepriseNom] = useState('');
  const [posteNom, setPosteNom] = useState('');
  const [applications, setApplications] = useState([]);
  /** Toutes les candidatures, archivées comprises : progression de l'objectif (AXE-1321). */
  const [allApplications, setAllApplications] = useState([]);
  const [applicationGoal, setApplicationGoal] = useState(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState({ target: '5', period: 'week' });
  const [goalSaving, setGoalSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  /** Sections repliées de la liste téléphone (AXE-1512), par id de colonne. */
  const [collapsedListSections, setCollapsedListSections] = useState({});
  const [applicationSearchQuery, setApplicationSearchQuery] = useState('');
  const [applicationSearchDebounced, setApplicationSearchDebounced] = useState('');
  /** Filtre métrique : `relancer` | null */
  const [candidaturesMetricFilter, setCandidaturesMetricFilter] = useState(null);
  /** Erreur locale Mes candidatures (ne touche pas `error`/`rapport` de la vue CV) */
  const [candidaturesError, setCandidaturesError] = useState('');
  /** Annonce lecteur d'écran après un changement de statut (AXE-1570). */
  const [statutAnnounce, setStatutAnnounce] = useState('');
  /* sidebar removed - now using topbar layout */
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(!!supabase);
  const [loginOtpExpired, setLoginOtpExpired] = useState(false);
  const [applicationDetailId, setApplicationDetailId] = useState(null);
  const iframeRef = useRef(null);
  const previewWrapRef = useRef(null);
  const chatMessagesEndRef = useRef(null);
  /** Photo Supabase : fenêtre 1 semaine ; si l'URL a expiré, déco + redirect login pour tout remettre à jour */
  const handlePhotoSessionExpired = () => {
    if (supabase) supabase.auth.signOut();
    navigate('/login', { replace: true });
  };
  // Modals quali (refus / interview) pour mémoire
  const [statutModalType, setStatutModalType] = useState(null);
  const [statutModalAppId, setStatutModalAppId] = useState(null);
  const [statutModalApp, setStatutModalApp] = useState(null);
  const [refusRaisonType, setRefusRaisonType] = useState('');
  const [refusRaison, setRefusRaison] = useState('');
  const [interviewDraft, setInterviewDraft] = useState(EMPTY_INTERVIEW);
  const [sourceOffreValue, setSourceOffreValue] = useState('');
  const [statutModalSubmitting, setStatutModalSubmitting] = useState(false);
  const [upgradeModalVisible, setUpgradeModalVisible] = useState(false);
  const [usage, setUsage] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [adaptStepIndex, setAdaptStepIndex] = useState(0);
  const [adaptStepLabels, setAdaptStepLabels] = useState([
    'Analyse des mots-clés',
    'Extraction des compétences',
    'Réécriture du résumé',
    'Adaptation des expériences',
    'Optimisation ATS',
    'Finalisation',
  ]);
  /** true quand l’API a répondu ; on n’affiche le résultat qu’une fois l’animation à la dernière étape */
  const [apiAdaptDone, setApiAdaptDone] = useState(false);
  /** CV partiel reçu à chaque étape du flux, pour les zones vertes avant le résultat final. */
  const [adaptLiveCv, setAdaptLiveCv] = useState(null);
  const pendingAdaptResultRef = useRef(null);
  /** Annule un flux d'adaptation précédent si un nouveau démarre (double clic / relance rapide). */
  const adaptRunAbortRef = useRef(null);
  /** Identifiant de run d’adaptation (évite qu’un AbortError d’un run annulé coupe l’UI d’un run plus récent). */
  const adaptRunGenRef = useRef(0);
  const adaptActiveRunIdRef = useRef(0);
  /** Évite un POST /api/render-html redondant juste après adaptation (HTML déjà fourni par le flux). */
  const suppressAdaptedPreviewRef = useRef(false);
  const sourceOffreDebounceRef = useRef(null);
  const [kanbanDraggedId, setKanbanDraggedId] = useState(null);
  const [kanbanDragOverColumn, setKanbanDragOverColumn] = useState(null);
  const [atsDisclaimerVisible, setAtsDisclaimerVisible] = useState(false);
  const [pendingPdfAction, setPendingPdfAction] = useState(null);
  const [exportAtsBlockModalOpen, setExportAtsBlockModalOpen] = useState(false);
  const [exportAtsBlockPendingAction, setExportAtsBlockPendingAction] = useState(null);
  const [exportAtsBlockModalShowMotsCles, setExportAtsBlockModalShowMotsCles] = useState(false);
  const [exportAtsBlockReminderMode, setExportAtsBlockReminderMode] = useState('every');
  const pendingExportTemplateOptionsRef = useRef(null);
  const preExportPendingActionRef = useRef(null);
  /** Indices export (poste / entreprise / confiance) alignés sur lastAdaptationId. */
  const exportHintsRef = useRef(null);
  const entrepriseFieldTouchedRef = useRef(false);
  const pdfEntrepriseModalMergedPosteRef = useRef('');
  const pdfEntrepriseModalPendingOptsRef = useRef(null);
  const pdfEntrepriseModalFormatRef = useRef('pdf');
  const [baseCvPdfLoading, setBaseCvPdfLoading] = useState(false);
  const [pdfEntrepriseModalOpen, setPdfEntrepriseModalOpen] = useState(false);
  const [pdfEntrepriseModalValue, setPdfEntrepriseModalValue] = useState('');
  const [exportPrepTemplateOptionsNonce, setExportPrepTemplateOptionsNonce] = useState(0);
  const [chatMessages, setChatMessages] = useState([]);
  const [adaptTodoPlan, setAdaptTodoPlan] = useState(null);
  const [, setAdaptTodoExplain] = useState('');
  const [, setAdaptTodoExplainLoading] = useState(false);
  /** En attente de la réponse /api/adapt-plan après envoi de l’offre. */
  const [adaptPlanLoading, setAdaptPlanLoading] = useState(false);
  const [adaptTodoLastAction, setAdaptTodoLastAction] = useState('');
  const [adaptLanguageModalOpen, setAdaptLanguageModalOpen] = useState(false);
  const [adaptLanguageMeta, setAdaptLanguageMeta] = useState(null);
  const pendingAdaptAfterLanguageRef = useRef(null);
  const [languagePreviewStatus, setLanguagePreviewStatus] = useState('idle');
  const languagePreviewSeqRef = useRef(0);
  const [adaptRunStepIds, setAdaptRunStepIds] = useState([]);
  /** Suivi des étapes par id (ordre backend ≠ ordre d’affichage de la todo). */
  const [adaptStreamRunningStepId, setAdaptStreamRunningStepId] = useState(null);
  const [adaptStreamDoneStepIds, setAdaptStreamDoneStepIds] = useState([]);
  const [adaptStreamMode, setAdaptStreamMode] = useState(false);
  const [expandedUserMessages, setExpandedUserMessages] = useState({});
  const [lastAdaptRunConfig, setLastAdaptRunConfig] = useState(null);
  /** Téléphone (AXE-1303) : aperçu du CV en plein écran, ouvert depuis la bulle du CV dans le chat. */
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  /** Étape du tutoriel qui montre l'aperçu (téléphone : ouvert en plein écran le temps de l'étape). */
  const [tourPreviewStep, setTourPreviewStep] = useState(false);
  const [cvEditPanelOpen, setCvEditPanelOpen] = useState(false);
  const [atsScoreOpen, setAtsScoreOpen] = useState(false);
  const [adaptRating, setAdaptRating] = useState(null);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [setupEntreprise, setSetupEntreprise] = useState('');
  const [setupPoste, setSetupPoste] = useState('');
  const [setupFiche, setSetupFiche] = useState('');
  const [addManualModalOpen, setAddManualModalOpen] = useState(false);
  const [candidaturesAddMenuOpen, setCandidaturesAddMenuOpen] = useState(false);
  const candidaturesAddMenuRef = useRef(null);
  const [addManualPoste, setAddManualPoste] = useState('');
  const [addManualEntreprise, setAddManualEntreprise] = useState('');
  const [addManualStatut, setAddManualStatut] = useState('candidature_envoyee');
  const [addManualSource, setAddManualSource] = useState('');
  const [addManualSubmitting, setAddManualSubmitting] = useState(false);
  const [addManualPdfLettre, setAddManualPdfLettre] = useState(null);
  const [addManualPdfCv, setAddManualPdfCv] = useState(null);
  const [addManualPdfFiche, setAddManualPdfFiche] = useState(null);
  const [justAddedAppId, setJustAddedAppId] = useState(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const welcomeExitRef = useRef(null);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  /** Erreur réseau/API sur GET /api/cv?profile=1 - ne pas confondre avec « profil vide ». */
  const [profileCvLoadError, setProfileCvLoadError] = useState(null);
  const [profileRefreshKey, setProfileRefreshKey] = useState(0);
  /** Évite de repasser onboardingChecked à false (écran « Chargement… ») sur un simple refresh profil / même user. */
  const profileGateIdentityRef = useRef('');
  /** Retour de « Partir de LinkedIn » : un CV encore vide ne doit pas renvoyer à Bienvenue. */
  const linkedinStartRef = useRef(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [mfaChallengeRequired, setMfaChallengeRequired] = useState(false);
  const [mfaChallengeChecked, setMfaChallengeChecked] = useState(false);
  const [templateId, setTemplateId] = useState(() => localStorage.getItem('cv_template_id') || 'minimal');
  const [templateOptions, setTemplateOptions] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cv_template_options') || '{}'); } catch { return {}; }
  });
  const [templatesList, setTemplatesList] = useState([]);
  /** Layout canvas Beta du profil (pour template virtuel `beta`). */
  const [profileLayout, setProfileLayout] = useState(null);
  const profileLayoutRef = useRef(null);
  profileLayoutRef.current = profileLayout;
  const lastBaseCvRef = useRef(null);
  lastBaseCvRef.current = lastBaseCv;

  const postRenderHtml = useCallback((body) => apiPost('/api/render-html', {
    ...body,
    ...betaCanvasRenderFieldsForCv(
      body?.template_id,
      profileLayoutRef.current,
      body?.base_cv || lastBaseCvRef.current,
      body?.cv,
    ),
  }), []);

  /* AXE-1419 : la fiche candidature rend la mise en page enregistrée. On lui donne celle que
     l'éditeur télécharge, à chaque changement du CV ou de la mise en page. Sans expériences au
     profil, le serveur a déjà peint le texte lui-même. */
  const savedCanvasRef = useRef(null);
  /** Enregistrement du CV en cours : la mise en page passe après, sinon il l'écraserait. */
  const cvPatchRef = useRef(null);
  useEffect(() => {
    if (!lastAdaptationId || !lastAdaptedCv || !lastBaseCv?.experiences?.length) return undefined;
    const { layout } = betaCanvasRenderFieldsForCv(templateId, profileLayout, lastBaseCv, lastAdaptedCv);
    if (!layout) return undefined;
    const sent = JSON.stringify(layout);
    const saved = savedCanvasRef.current;
    if (saved?.cv === lastAdaptedCv && saved.sent === sent) return undefined;
    const timer = window.setTimeout(async () => {
      savedCanvasRef.current = { cv: lastAdaptedCv, sent };
      await cvPatchRef.current?.catch(() => {});
      apiPatch(`/api/applications/${encodeURIComponent(lastAdaptationId)}`, { canvas_layout: layout })
        .catch(() => { savedCanvasRef.current = null; });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [lastAdaptationId, lastAdaptedCv, lastBaseCv, templateId, profileLayout]);

  const postPdfBlob = useCallback((body) => apiPostBlob('/api/pdf', {
    ...body,
    ...betaCanvasRenderFieldsForCv(
      body?.template_id,
      profileLayoutRef.current,
      body?.base_cv || lastBaseCvRef.current,
      body?.cv,
    ),
  }), []);

  /**
   * Wrapper a appeler quand l utilisateur CHOISIT explicitement un nouveau
   * template (vs hydratation depuis Supabase / localStorage qui doivent
   * preserver les options telles quelles).
   *
   * Probleme resolu : les `templateOptions` (couleurs, polices, booleens
   * d affichage) sont specifiques a chaque template. Si l user passe d un
   * template avec en-tete fonce (header_color sombre par exemple) a un
   * template a en-tete blanc, l ancienne couleur reste appliquee via
   * `--cv-header-color`, ce qui peut rendre le header illisible (texte
   * blanc sur fond blanc).
   *
   * Solution : a chaque changement EXPLICITE de template, on reset les
   * options aux defauts du nouveau template. Si l user veut personnaliser,
   * il refait ses reglages dans l inspecteur.
   *
   * Note : on accepte un parametre `templates` optionnel pour les cas ou
   * `templatesList` n est pas encore charge (rare, mais defensive).
   */
  const handleUserPickTemplate = useCallback((nextId, templates = templatesList) => {
    setTemplateId(nextId);
    const list = withBetaCanvasTemplate(templates);
    const nextTemplate = Array.isArray(list)
      ? list.find((t) => t && t.id === nextId)
      : null;
    setTemplateOptions(nextTemplate ? resetTemplateOptionsToDefaults(nextTemplate) : {});
  }, [templatesList]);
  const [tourRestartKey, setTourRestartKey] = useState(0);
  /** Incrémenté pour démonter le tour phase 1 si l’utilisateur lance la 1re adapt sans avoir cliqué « Terminer » (le spotlight laisse passer les clics). */
  const [phase1DismissForAdaptKey, setPhase1DismissForAdaptKey] = useState(0);
  const [phase2TourOpenTrigger, setPhase2TourOpenTrigger] = useState(0);
  const [tourHighlightStepActive, setTourHighlightStepActive] = useState(false);
  const [tourDemoPreviewHtml, setTourDemoPreviewHtml] = useState('');
  const prevTourHighlightRef = useRef(false);
  const cvChatComposerRef = useRef(null);
  const profileImportRef = useRef(null);
  const [emptyProfileBlocked, setEmptyProfileBlocked] = useState(false);
  const contextFilesRef = useRef([]);
  const contextUploadSeqRef = useRef(0);
  /** Après la 1re adaptation réussie (chat), ouvre le tutoriel phase 2 - pas au début (évite conflit avec le modal « en cours »). */
  const openPhase2AfterFirstAdaptRef = useRef(false);

  const guidedTourUid = session?.user?.id || '';
  const tourKeyPhase1 = guidedTourUid ? `main_phase1_${guidedTourUid}` : 'main_phase1';
  const tourKeyPhase2 = guidedTourUid ? `main_phase2_${guidedTourUid}` : 'main_phase2';

  const getPersistedPlanStorageKey = useCallback(() => {
    const uid = session?.user?.id;
    if (!uid) return null;
    return `${ADAPT_PLAN_STORAGE_PREFIX}${uid}`;
  }, [session?.user?.id]);

  const getAdaptDraftStorageKey = useCallback(() => {
    const uid = session?.user?.id;
    if (!uid) return null;
    return `${ADAPT_DRAFT_STORAGE_PREFIX}${uid}`;
  }, [session?.user?.id]);

  const handleTourStepChange = useCallback((step) => {
    setTourHighlightStepActive(step?.id === TOUR_STEP_PREVIEW_AI_HIGHLIGHT);
    setTourPreviewStep(Boolean(step?.preview));
    // Téléphone : une étape sur le chat le remet à l'écran si le CV était ouvert en plein écran.
    if (step && !step.preview) setMobilePreviewOpen(false);
  }, []);

  const handleTourPhase2StepChange = useCallback((step) => {
    setTourHighlightStepActive(false);
    setTourPreviewStep(Boolean(step?.preview));
    if (step && !step.preview) setMobilePreviewOpen(false);
  }, []);

  const bumpPostFirstAdaptTour = useCallback(() => {
    if (!guidedTourUid) return;
    try {
      const p2Key = `cv_bot_tour_done_${tourKeyPhase2}`;
      const p1Key = `cv_bot_tour_done_${tourKeyPhase1}`;
      if (localStorage.getItem(p2Key) === '1') return;
      if (localStorage.getItem(p1Key) !== '1') {
        localStorage.setItem(p1Key, '1');
        setPhase1DismissForAdaptKey((k) => k + 1);
      }
      setPhase2TourOpenTrigger((n) => n + 1);
    } catch (_) { /* ignore */ }
  }, [guidedTourUid, tourKeyPhase1, tourKeyPhase2]);

  const handleRestartTour = () => {
    try {
      localStorage.removeItem('cv_bot_tour_done_main');
      localStorage.removeItem('cv_bot_tour_done_main_phase1');
      localStorage.removeItem('cv_bot_tour_done_main_phase2');
      if (guidedTourUid) {
        localStorage.removeItem(`cv_bot_tour_done_main_phase1_${guidedTourUid}`);
        localStorage.removeItem(`cv_bot_tour_done_main_phase2_${guidedTourUid}`);
      }
    } catch (_) { /* ignore */ }
    setPhase2TourOpenTrigger(0);
    setPhase1DismissForAdaptKey(0);
    setTourRestartKey((k) => k + 1);
  };

  // Titre de l’onglet selon la route (évite que la home affiche encore "FAQ" après navigation)
  useEffect(() => {
    const titles = {
      '/': "AxeL Job - CV adapté à chaque offre en 1 clic | IA & score ATS",
      '/faq': "CV, ATS et IA : les réponses aux questions que tout le monde se pose | AxeL Job",
      '/ats': "ATS : qu'est-ce que c'est et comment ça fonctionne vraiment ? | AxeL Job",
      '/score-ats': "Score ATS AxeL Job : comment il est calculé, ce qu'il mesure et ses limites | AxeL Job",
      '/login': "Connexion | AxeL Job",
      '/inscription': "Inscription | AxeL Job",
      '/mot-de-passe-oublie': "Mot de passe oublié | AxeL Job",
      '/modeles-cv': "Modèles de CV : comment choisir un template qui passe l'ATS et convainc un recruteur | AxeL Job",
      '/guide-cv': "Comment faire un bon CV : les règles qui font vraiment la différence | AxeL Job",
      '/erreurs-cv': "Les 7 erreurs les plus courantes dans un CV (et comment les corriger) | AxeL Job",
      '/cv-par-metier': "CV par secteur : les mots-clés qui font la différence en tech, marketing et finance | AxeL Job",
      '/cv-adapte-chaque-offre': "Pourquoi adapter son CV à chaque offre d'emploi (et comment le faire efficacement) | AxeL Job",
      '/ats-en-france': "Les ATS utilisés en France : Workday, Taleo, Teamtailor, Welcome to the Jungle… | AxeL Job",
      '/lettre-de-motivation': "Lettre de motivation en 2026 : est-elle encore utile ? | AxeL Job",
      '/cv-reconversion-sans-experience': "CV de reconversion et CV sans expérience (étudiant, alternance) : comment le construire | AxeL Job",
      '/mentions-legales': "Mentions légales | AxeL Job",
      '/confidentialite': "Confidentialité | AxeL Job",
      '/cgu': "CGU | AxeL Job",
      '/a-propos': "À propos d'AxeL Job : qui édite le site et qui écrit les guides | AxeL Job",
    };
    const exact = titles[pathname];
    if (exact) {
      document.title = exact;
      return;
    }
    if (pathname.startsWith('/app')) document.title = appTitleFor(pathname);
  }, [pathname]);

  // Meta robots : sync client sur les routes SPA ; en prod /login sert login.html (noindex déjà dans le HTML)
  useEffect(() => {
    syncRobotsMeta(pathname);
  }, [pathname]);

  // Espace /app : masquer le bouton flottant « Paramètres cookies » (accès via menu compte uniquement).
  useEffect(() => {
    const el = document.getElementById('axel-cookie-settings');
    if (!el) return;
    if (pathname.startsWith('/app')) {
      el.setAttribute('hidden', '');
    } else {
      try {
        const raw = localStorage.getItem('axel_job_consent_v1');
        const ok = raw && JSON.parse(raw).v === 1;
        if (ok) el.removeAttribute('hidden');
        else el.setAttribute('hidden', '');
      } catch (_) {
        el.setAttribute('hidden', '');
      }
    }
  }, [pathname]);

  // Liste des templates : fetch UNE FOIS quand on entre dans /app et à chaque changement
  // d'identité utilisateur (login/logout). Avant : refetch à chaque navigation interne /app/*
  // → 4-6 appels inutiles par session. Le backend a un cache TTL 5 min, mais autant ne pas
  // payer le round-trip + GZip + setState + rerender quand rien n'a changé.
  const isInApp = pathname.startsWith('/app');
  const sessionUserId = session?.user?.id || null;
  useEffect(() => {
    if (!isInApp) return;
    apiGet('/api/templates')
      .then((data) => setTemplatesList(Array.isArray(data) ? data : []))
      .catch(() => setTemplatesList([]));
  }, [isInApp, sessionUserId]);

  // Persist template choice (localStorage + base de données)
  useEffect(() => {
    localStorage.setItem('cv_template_id', templateId);
  }, [templateId]);
  useEffect(() => {
    localStorage.setItem('cv_template_options', JSON.stringify(templateOptions));
  }, [templateOptions]);

  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => {
      apiPatch('/api/cv', { template_id: templateId, template_options: templateOptions }).catch(() => {
        /* ignore */
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [session, templateId, templateOptions]);

  const templateParams = { template_id: templateId, template_options: templateOptions };
  const templateKey = `${templateId}|${JSON.stringify(templateOptions)}|layout:${profileLayout ? '1' : '0'}`;

  // Garder HTML original/modifié pour l'iframe et CvEditablePreview
  const wantHighlight = !!(lastBaseCv && lastAdaptedCv);

  const templateIdForPreviewRef = useRef(templateId);
  const templateOptionsForPreviewRef = useRef(templateOptions);
  templateIdForPreviewRef.current = templateId;
  templateOptionsForPreviewRef.current = templateOptions;

  const prevHadSessionRef = useRef(false);
  const prevAdaptedCvRef = useRef(lastAdaptedCv);
  const prevWantHighlightRef = useRef(wantHighlight);
  const prevLastBaseCvRef = useRef(lastBaseCv);
  const prevLastSelectionA4Ref = useRef(lastSelectionA4);
  /** Pour déclencher un rendu preview immédiat quand le template sync (API / profil) sans attendre le debounce. */
  const prevCvPreviewTemplateKeyRef = useRef(null);
  const languagePreviewCvRef = useRef(null);
  const lastLocalizedSourceFpRef = useRef('');
  const applyLanguagePreviewRef = useRef(null);
  const adaptTodoPlanRef = useRef(adaptTodoPlan);
  adaptTodoPlanRef.current = adaptTodoPlan;
  const languagePreviewStatusRef = useRef(languagePreviewStatus);
  languagePreviewStatusRef.current = languagePreviewStatus;

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    setUnauthorizedCallback(() => {
      setAuthToken(null);
      supabase.auth.signOut();
    });
    fetchAuthSessionWithTimeout(supabase)
      .then((s) => {
        setSession(s);
        setAuthToken(s?.access_token ?? null);
        setAuthLoading(false);
      })
      .catch(() => {
        setAuthLoading(false);
      });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setAuthToken(s?.access_token ?? null);
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      if (s) setMfaChallengeChecked(false);
      if (event === 'SIGNED_IN' && s?.user) {
        maybeEmitSignUpForSession(s.user);
        maybeEmitProductLogin(s.user, trackEvent);
        apiPost('/api/account/sign-in', {}).catch(() => {});
      }
      if (event === 'SIGNED_OUT') clearProductLoginSent();
    });
    return () => subscription?.unsubscribe();
  }, []);

  // Choix « Nouvel éditeur » mémorisé par compte (AXE-1506) ; avant l'affichage pour éviter un flash.
  useLayoutEffect(() => {
    setBetaModeUser(session?.user?.id);
  }, [session?.user?.id]);

  // Compte supprimé côté Supabase : le JWT peut rester valide un moment - getUser() interroge Auth et déclenche une déconnexion si l’utilisateur n’existe plus.
  useEffect(() => {
    if (!supabase || !session?.user?.id) return undefined;
    const kickIfGone = () => {
      supabase.auth.getUser().then(({ data, error }) => {
        if (error || !data?.user) {
          setAuthToken(null);
          supabase.auth.signOut({ scope: 'local' });
        }
      });
    };
    kickIfGone();
    const intervalMs = 90_000;
    const id = setInterval(kickIfGone, intervalMs);
    const onVis = () => {
      if (document.visibilityState === 'visible') kickIfGone();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', kickIfGone);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', kickIfGone);
    };
  }, [supabase, session?.user?.id]);

  // Si l'utilisateur a activé la MFA (optionnel), demander le code TOTP après connexion
  useEffect(() => {
    if (!session || authLoading || recoveryMode || !supabase?.auth?.mfa?.getAuthenticatorAssuranceLevel) return;
    if (mfaChallengeChecked) return;
    setMfaChallengeChecked(true);
    supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      .then(({ data, error }) => {
        if (error || !data) return;
        if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') setMfaChallengeRequired(true);
      })
      .catch(() => {
        /* ignore */
      });
  }, [session, authLoading, recoveryMode, mfaChallengeChecked]);

  useEffect(() => {
    ensureAnalyticsFirstTouch();
  }, []);

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    let attr;
    try {
      attr = getStoredAttribution();
    } catch {
      attr = null;
    }
    if (!attr || !attr.partner_code) return;
    const key = `cv_bot_referral_capture_v1:${uid}`;
    try {
      if (sessionStorage.getItem(key) === '1') return;
    } catch {
      /* sessionStorage unavailable */
    }
    apiPost('/api/referral/capture', { attribution: attr })
      .then((res) => {
        if (res?.ok) {
          try {
            sessionStorage.setItem(key, '1');
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {
        /* keep silent: retry on next reload */
      });
  }, [session?.user?.id]);

  useViewAnalytics({ view: analyticsView, pathname, session });

  useEffect(() => {
    if (!session) {
      profileGateIdentityRef.current = '';
      return;
    }
    if (authLoading) return;
    const uid = session.user?.id || '';
    const email = (session.user?.email || '').trim();
    const identity = `${uid}|${email}`;
    const identityChanged = profileGateIdentityRef.current !== identity;
    if (identityChanged) {
      profileGateIdentityRef.current = identity;
      setOnboardingChecked(false);
    }
    setProfileCvLoadError(null);
    // Lu avant le chargement : ProfileView efface l'intention dès qu'il ouvre la fenêtre.
    if (session.provider_token && isLinkedInSyncReturn({ storage: localStorage, url: window.location.href })) {
      linkedinStartRef.current = true;
    }
    const controller = new AbortController();
    apiGet('/api/cv?profile=1', { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        const empty = !data || (typeof data === 'object' && Object.keys(data).length === 0);
        setNeedsOnboarding(empty && !linkedinStartRef.current);
        if (data?.template_id !== undefined && (data.template_id || '').trim()) setTemplateId((data.template_id || '').trim() || 'minimal');
        if (data?.template_options !== undefined && typeof data.template_options === 'object') setTemplateOptions(data.template_options || {});
        if (data && typeof data === 'object' && 'layout' in data) {
          setProfileLayout(data.layout && typeof data.layout === 'object' ? data.layout : null);
        }
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        setProfileCvLoadError(
          error?.message || 'Impossible de charger ton profil. Vérifie ta connexion puis réessaie.',
        );
        setNeedsOnboarding(false);
      })
      .finally(() => {
        if (!controller.signal.aborted) setOnboardingChecked(true);
      });
    return () => controller.abort();
  }, [session?.user?.id, session?.user?.email, authLoading, profileRefreshKey]);

  // Ancienne clé tutoriel unique → marquer les deux phases comme vues pour ce compte (évite de re-montrer le tour aux anciens utilisateurs).
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    try {
      if (localStorage.getItem('cv_bot_tour_done_main') === '1') {
        const p1k = `cv_bot_tour_done_main_phase1_${uid}`;
        const p2k = `cv_bot_tour_done_main_phase2_${uid}`;
        if (localStorage.getItem(p1k) !== '1') localStorage.setItem(p1k, '1');
        if (localStorage.getItem(p2k) !== '1') localStorage.setItem(p2k, '1');
      }
    } catch (_) { /* ignore */ }
  }, [session?.user?.id]);

  // Pont onboarding : focus sur le champ offre une fois sur la page CV (clic « Lancer ma première candidature »).
  useEffect(() => {
    if (!session?.user?.id || !isCvView || needsOnboarding || !onboardingChecked) return;
    try {
      const k = `cv_bot_post_onb_bridge_${session.user.id}`;
      if (sessionStorage.getItem(k) !== '1') return;
      sessionStorage.removeItem(k);
      const id = requestAnimationFrame(() => {
        cvChatComposerRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    } catch (_) { /* ignore */ }
  }, [session?.user?.id, isCvView, needsOnboarding, onboardingChecked]);

  // Détecter erreur lien expiré (ex. réinitialisation mot de passe) sur /login
  useEffect(() => {
    if (pathname !== '/login') {
      setLoginOtpExpired(false);
      return;
    }
    if (typeof window === 'undefined' || authLoading) return;
    const hash = window.location.hash || '';
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const code = params.get('error_code');
    const hasTokens = params.has('access_token') || params.has('refresh_token');
    if (hasTokens) return;
    const expiredCodes = ['otp_expired', 'expired_token', 'invalid_otp'];
    const expired = code && expiredCodes.includes(code);
    if (expired) {
      setLoginOtpExpired(true);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [pathname, authLoading]);

  // Redirections selon auth et route
  useEffect(() => {
    if (authLoading) return;
    if (!supabase) return;
    if (!session) sawNoSessionRef.current = true;
    if (session) {
      /* AXE-1420 : refus chez LinkedIn, on retourne au profil (Bienvenue s'il est vide). */
      if (isLinkedInSyncRefusal({ storage: localStorage, url: window.location.href })) {
        navigate('/app/profil', { replace: true });
        return;
      }
      const params = new URLSearchParams(location.search);
      /* Session apparue pendant cette visite (formulaire soumis) : l'utilisateur vient de se connecter. */
      const entry = decidePublicEntry({
        hasSession: true,
        pathname,
        locationState: location.state,
        authCallback: hasPendingAuthCallback() || sawNoSessionRef.current,
      });
      if (entry === 'stay') {
        /* AXE-504 : simple visite d'une page publique, la session reste en mémoire sans rediriger */
      } else if (entry === 'enter') {
        consumeAuthCallback();
        sawNoSessionRef.current = false;
        if (wantsProCheckout(location.search)) {
          consumePlanIntentIfPro();
          navigate(APP_DEFAULT_ROUTE, { replace: true });
          setTimeout(() => handleUpgradeClick(), 500);
        } else {
          const nextPath = params.get('next');
          const safeNext = nextPath && nextPath.startsWith('/app/') && !nextPath.includes('//') ? nextPath : null;
          if (safeNext) {
            navigate(safeNext, { replace: true });
          } else {
            navigate('/app', { replace: true });
          }
        }
      } else if (pathname === '/app' || pathname === '/app/') {
        const search = location.search || '';
        navigate(APP_DEFAULT_ROUTE + search, { replace: true });
      }
    } else {
      if (pathname.startsWith('/app')) {
        const hash = typeof window !== 'undefined' ? (window.location.hash || '') : '';
        const search = typeof window !== 'undefined' ? (window.location.search || '') : '';
        const hasOAuthCallback = /(access_token|refresh_token)=/.test(hash) || /[?&]code=/.test(search);
        if (hasOAuthCallback) return;
        navigate('/', { replace: true });
      }
    }
  }, [session, pathname, authLoading, navigate, location.search, location.state]);

  /* AXE-1019 : /app/settings, /app/support et /app/compte → onglet de la page Compte. */
  useEffect(() => {
    const dest = accountRedirectFor(pathname);
    if (dest) navigate(dest + location.search, { replace: true, state: location.state });
  }, [pathname, navigate, location.search, location.state]);

  /* /app sans sous-chemin reconnu → CV (évite état incohérent URL / contenu) */
  useEffect(() => {
    if (!session || authLoading) return;
    if (!pathname.startsWith('/app')) return;
    if (!isKnownAppPathname(pathname)) navigate(APP_DEFAULT_ROUTE, { replace: true });
  }, [session, authLoading, pathname, navigate]);

  /* AXE-500 : l'écran Bienvenue a sa route. /app/cv ne l'affiche pas. */
  useEffect(() => {
    if (!session || authLoading || !onboardingChecked) return;
    if (!pathname.startsWith('/app')) return;
    const onWelcome = pathname.startsWith(APP_ROUTES.bienvenue);
    if (needsOnboarding && !onWelcome) {
      navigate(APP_ROUTES.bienvenue, { replace: true });
      return;
    }
    if (!needsOnboarding && onWelcome) {
      const dest = welcomeExitRef.current || APP_DEFAULT_ROUTE;
      welcomeExitRef.current = null;
      navigate(dest, { replace: true });
    }
  }, [session, authLoading, onboardingChecked, needsOnboarding, pathname, navigate]);

  const setPreviewHtml = (html) => {
    const s = typeof html === 'string' ? html : '';
    setPreviewHtmlFallback(s);
    const apply = () => {
      if (!iframeRef.current || !s) return false;
      const iframe = iframeRef.current;
      iframe.style.opacity = '0';
      iframe.srcdoc = s;
      const onLoad = () => {
        iframe.style.opacity = '1';
        iframe.removeEventListener('load', onLoad);
        resizeIframeToContent(iframe);
      };
      iframe.addEventListener('load', onLoad);
      return true;
    };
    if (!apply()) {
      requestAnimationFrame(() => {
        if (!apply()) requestAnimationFrame(() => { apply(); });
      });
    }
  };

  // Hauteur = document complet : un seul scroll sur .preview-wrap (pas de scroll dans l’iframe)
  const resizeIframeToContent = useCallback((iframe) => {
    try {
      const doc = iframe.contentDocument;
      if (!doc || !doc.documentElement) return;
      applyA4PageFramesToDocument(doc, {
        onLayout: () => syncCvPreviewIframeHeight(iframe),
      });
      syncCvPreviewIframeHeight(iframe);
    } catch (_) { /* cross-origin or not loaded */ }
  }, []);

  // Changement de template / options / HTML : réappliquer cadres A4 + hauteur (load sur srcdoc pas toujours fiable)
  useEffect(() => {
    if (!isCvView) return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    const run = () => {
      try {
        if (!iframe.contentDocument?.body) return;
        resizeIframeToContent(iframe);
      } catch (_) { /* ignore */ }
    };
    const t0 = window.setTimeout(run, 0);
    const t1 = window.setTimeout(run, 120);
    const t2 = window.setTimeout(run, 380);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [
    isCvView,
    templateKey,
    previewVariant,
    modifiedPreviewHtml,
    originalPreviewHtml,
    tourHighlightStepActive,
    tourDemoPreviewHtml,
    resizeIframeToContent,
  ]);

  const showError = (msg) => {
    setError(msg);
    setRapport(null);
  };
  const hideError = () => setError('');

  const loadInitialPreview = async (tid = templateId, opts = templateOptions) => {
    if (!session) {
      setPreviewHtml('<link rel="stylesheet" href="/ds-tokens.css"><div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--ds-color-text-subtle);font-family:Plus Jakarta Sans,sans-serif;padding:2rem;text-align:center"><p>Connecte-toi pour voir l\'aperçu de ton CV.</p></div>');
      return;
    }
    try {
      const params = new URLSearchParams({ template_id: tid });
      if (opts && Object.keys(opts).length > 0) {
        params.set('template_options', JSON.stringify(opts));
      }
      const html = await apiGet(`/api/cv/preview?${params.toString()}`);
      setPreviewHtml(html);
    } catch {
      setPreviewHtml('<link rel="stylesheet" href="/ds-tokens.css"><div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--ds-color-text-subtle);font-family:Plus Jakarta Sans,sans-serif;padding:2rem;text-align:center"><p>Complète ton profil pour voir l\'aperçu de ton CV ici.</p></div>');
    }
  };

  // Aperçu original / modifié : debounce si seuls template_id / template_options changent (sliders, couleurs).
  // Dépendre de session?.user?.id (pas de session) : Supabase renvoie souvent un nouvel objet session au refresh token,
  // ce qui relançait cet effet en boucle. Ne pas fetch hors onglet CV : évite travail réseau + flash quand on navigue ailleurs.
  useEffect(() => {
    if (!session) {
      prevHadSessionRef.current = false;
      return;
    }
    if (!isCvView) return;
    /** Pendant le flux NDJSON, le HTML arrive déjà dans le client - évite des POST /render-html en rafale. */
    if (adaptStreamMode) return;

    const sessionBecameActive = !prevHadSessionRef.current;
    prevHadSessionRef.current = true;

    const adaptChanged = lastAdaptedCv !== prevAdaptedCvRef.current;
    const highlightChanged = wantHighlight !== prevWantHighlightRef.current;
    const baseChanged = lastBaseCv !== prevLastBaseCvRef.current;
    const selectionChanged = lastSelectionA4 !== prevLastSelectionA4Ref.current;

    prevAdaptedCvRef.current = lastAdaptedCv;
    prevWantHighlightRef.current = wantHighlight;
    prevLastBaseCvRef.current = lastBaseCv;
    prevLastSelectionA4Ref.current = lastSelectionA4;

    const templateKeyChanged =
      prevCvPreviewTemplateKeyRef.current != null && prevCvPreviewTemplateKeyRef.current !== templateKey;
    prevCvPreviewTemplateKeyRef.current = templateKey;

    const immediate =
      sessionBecameActive
      || adaptChanged
      || highlightChanged
      || baseChanged
      || selectionChanged
      || templateKeyChanged;

    const run = () => {
      const tid = templateIdForPreviewRef.current;
      const opts = templateOptionsForPreviewRef.current;
      if (adaptChanged && suppressAdaptedPreviewRef.current && lastAdaptedCv) {
        suppressAdaptedPreviewRef.current = false;
        if (lastBaseCv) {
          postRenderHtml({ cv: lastBaseCv, template_id: tid, template_options: opts, guide: true })
            .then((html) => setOriginalPreviewHtml(html))
            .catch(() => {
        /* ignore */
      });
        }
        return;
      }
      if (lastAdaptedCv) {
        postRenderHtml({
          cv: lastAdaptedCv,
          base_cv: lastBaseCv || undefined,
          highlight_changes: wantHighlight,
          template_id: tid,
          template_options: opts,
          selection_a4: lastSelectionA4 || undefined,
        })
          .then((html) => {
            setModifiedPreviewHtml(html);
          })
          .catch(() => {
        /* ignore */
      });
      } else if (languagePreviewCvRef.current) {
        const plan = adaptTodoPlanRef.current;
        const sourceFp = localizationSourceFingerprint(lastBaseCv);
        const previewStale =
          plan?.outputLanguage === 'offer'
          && Boolean(sourceFp)
          && sourceFp !== lastLocalizedSourceFpRef.current;
        if (!previewStale) {
          postRenderHtml({
            cv: languagePreviewCvRef.current,
            base_cv: lastBaseCv || undefined,
            highlight_changes: false,
            template_id: tid,
            template_options: opts,
          })
            .then((html) => {
              setModifiedPreviewHtml(html);
              setPreviewHtml(html);
            })
            .catch(() => {
        /* ignore */
      });
        }
      } else if (!tourHighlightStepActive) {
        loadInitialPreview(tid, opts);
      }
      if (lastBaseCv) {
        postRenderHtml({ cv: lastBaseCv, template_id: tid, template_options: opts, guide: true })
          .then((html) => setOriginalPreviewHtml(html))
          .catch(() => {
        /* ignore */
      });
      }
    };

    if (immediate) {
      run();
      return;
    }

    const t = setTimeout(run, TEMPLATE_PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [session?.user?.id, isCvView, templateKey, wantHighlight, lastAdaptedCv, lastBaseCv, lastSelectionA4, tourHighlightStepActive, adaptStreamMode]);

  // Tutoriel : surlignage vert réel (API render-html + highlight_changes), sur le CV adapté ou une démo
  useEffect(() => {
    if (!tourHighlightStepActive || !session || !isCvView) return;
    let cancelled = false;
    const run = async () => {
      try {
        if (lastAdaptedCv && lastBaseCv) {
          const html = await postRenderHtml({
            cv: lastAdaptedCv,
            base_cv: lastBaseCv,
            highlight_changes: true,
            template_id: templateId,
            template_options: templateOptions,
            selection_a4: lastSelectionA4 || undefined,
          });
          if (!cancelled) setModifiedPreviewHtml(html);
          return;
        }
        if (!lastAdaptedCv && (!lastBaseCv || !hasProfilMinContent(lastBaseCv))) {
          if (!cancelled) setTourDemoPreviewHtml(TOUR_INSTANT_GREEN_DEMO_HTML);
          return;
        }
        if (lastBaseCv && hasProfilMinContent(lastBaseCv)) {
          const adapted = buildTourDemoAdaptedFromBase(lastBaseCv);
          const html = await postRenderHtml({
            cv: adapted,
            base_cv: lastBaseCv,
            highlight_changes: true,
            template_id: templateId,
            template_options: templateOptions,
          });
          if (!cancelled) setTourDemoPreviewHtml(html);
          return;
        }
        const html = await postRenderHtml({
          cv: TOUR_STATIC_DEMO_ADAPTED_CV,
          base_cv: TOUR_STATIC_DEMO_BASE_CV,
          highlight_changes: true,
          template_id: templateId,
          template_options: templateOptions,
        });
        if (!cancelled) setTourDemoPreviewHtml(html);
      } catch {
        if (!cancelled) setTourDemoPreviewHtml(TOUR_INSTANT_GREEN_DEMO_HTML);
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [
    tourHighlightStepActive,
    session?.user?.id,
    isCvView,
    lastAdaptedCv,
    lastBaseCv,
    templateId,
    templateOptions,
    lastSelectionA4,
  ]);

  useEffect(() => {
    if (tourHighlightStepActive) {
      prevTourHighlightRef.current = true;
      return;
    }
    setTourDemoPreviewHtml('');
    if (prevTourHighlightRef.current) {
      prevTourHighlightRef.current = false;
      if (!lastAdaptedCv && session && isCvView) {
        loadInitialPreview();
      }
      if (lastAdaptedCv) {
        postRenderHtml({
          cv: lastAdaptedCv,
          base_cv: lastBaseCv || undefined,
          highlight_changes: !!(lastBaseCv && lastAdaptedCv),
          template_id: templateId,
          template_options: templateOptions,
          selection_a4: lastSelectionA4 || undefined,
        })
          .then((html) => { setModifiedPreviewHtml(html); })
          .catch(() => {
        /* ignore */
      });
      }
    }
  }, [
    tourHighlightStepActive,
    lastAdaptedCv,
    lastBaseCv,
    session?.user?.id,
    isCvView,
    templateId,
    templateOptions,
    lastSelectionA4,
  ]);

  const loadApplications = async () => {
    try {
      const list = await apiGet('/api/applications?archived=1');
      setAllApplications(list);
      setApplications(showArchived ? list : list.filter((a) => !a.archived));
    } catch {
      setAllApplications([]);
      setApplications([]);
    }
  };

  const loadApplicationGoal = async () => {
    try {
      const data = await apiGet('/api/applications/goal');
      setApplicationGoal(data?.goal || null);
    } catch {
      setApplicationGoal(null);
    }
  };

  const saveApplicationGoal = async (goal) => {
    setGoalSaving(true);
    try {
      const data = await apiPut('/api/applications/goal', { goal });
      setApplicationGoal(data?.goal || null);
      setGoalModalOpen(false);
      setCandidaturesError('');
    } catch (e) {
      setCandidaturesError(e?.message || 'Impossible d’enregistrer l’objectif.');
    } finally {
      setGoalSaving(false);
    }
  };

  const openGoalModal = () => {
    setGoalDraft({
      target: String(applicationGoal?.target || 5),
      period: applicationGoal?.period || 'week',
    });
    setGoalModalOpen(true);
  };

  /** Réinitialise l’espace « Adapter un CV » : nouveau fil de chat, nouvel adapt (sans toucher aux candidatures déjà enregistrées). */
  const resetAdaptationWorkspace = () => {
    setMobilePreviewOpen(false);
    setLastAdaptedCv(null);
    setAdaptLiveCv(null);
    setLastAdaptationId(null);
    setLastSelectionA4(null);
    setRapport(null);
    setRapportBefore(null);
    setExportBlockVisible(false);
    setChatMessages([]);
    cvChatComposerRef.current?.clear();
    try {
      const draftKey = getAdaptDraftStorageKey();
      if (draftKey) localStorage.removeItem(draftKey);
    } catch {
      /* ignore localStorage */
    }
    setAdaptTodoPlan(null);
    setAdaptPlanLoading(false);
    setAdaptTodoExplain('');
    setAdaptTodoExplainLoading(false);
    setAdaptTodoLastAction('');
    setLanguagePreviewStatus('idle');
    languagePreviewSeqRef.current += 1;
    languagePreviewCvRef.current = null;
    lastLocalizedSourceFpRef.current = '';
    try {
      const key = getPersistedPlanStorageKey();
      if (key) localStorage.removeItem(key);
    } catch {
      /* ignore localStorage */
    }
    setAnnonce('');
    contextUploadSeqRef.current += 1;
    setContextFiles([]);
    contextFilesRef.current = [];
    setContextDocMeta([]);
    setDocumentsContext('');
    setContextDocError('');
    setContextDocStatus('');
    setLastAdaptRunConfig(null);
    setAdaptRating(null);
    setApiAdaptDone(false);
    pendingAdaptResultRef.current = null;
    setOriginalPreviewHtml('');
    setModifiedPreviewHtml('');
    setPreviewHtmlFallback('');
    setPreviewVariant('modified');
    setSourceOffreValue('');
    setEntrepriseNom('');
    setPosteNom('');
    exportHintsRef.current = null;
    entrepriseFieldTouchedRef.current = false;
    setError('');
    setCvEditPanelOpen(false);
    setAdaptStepIndex(0);
    setAdaptStepLabels([
      'Analyse des mots-clés',
      'Extraction des compétences',
      'Réécriture du résumé',
      'Adaptation des expériences',
      'Optimisation ATS',
      'Finalisation',
    ]);
    setAdaptRunStepIds([]);
    setAdaptStreamRunningStepId(null);
    setAdaptStreamDoneStepIds([]);
    setAdaptStreamMode(false);
    setAdapting(false);
    apiGet('/api/cv')
      .then((cv) => {
        if (cv) {
          setLastBaseCv(cv);
          setFreshPreviewPhotoUrl(cv.photo_url ?? null);
        }
      })
      .catch(() => {
        /* ignore */
      });
    loadInitialPreview();
  };

  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const closeConfirmRestart = useCallback(() => setConfirmRestartOpen(false), []);
  const requestNewCandidatureWorkspace = () => {
    if (adapting) return;
    if (lastAdaptedCv || chatMessages.length > 0) {
      setConfirmRestartOpen(true);
      return;
    }
    startNewCandidatureWorkspace();
  };
  const startNewCandidatureWorkspace = () => {
    setConfirmRestartOpen(false);
    trackEvent('new_candidature_workspace', { had_adapted_cv: !!lastAdaptedCv });
    resetAdaptationWorkspace();
  };

  // Vue CV : charger le CV depuis l’API puis l’aperçu (évite la course loadInitialPreview avant que le CV soit en base, ex. fin d’onboarding sur /app/cv).
  useEffect(() => {
    if (!session) return;
    if (view !== 'cv') return;
    if (!onboardingChecked || needsOnboarding) return;
    let cancelled = false;
    apiGet('/api/cv')
      .then((cv) => {
        if (cancelled) return;
        if (cv) {
          setLastBaseCv(cv);
          setFreshPreviewPhotoUrl(cv.photo_url ?? null);
        }
      })
      .catch(() => {
        /* ignore */
      })
      .then(() => {
        if (cancelled) return;
        const adapted = lastAdaptedCvRef.current;
        const tid = templateIdForPreviewRef.current;
        const opts = templateOptionsForPreviewRef.current;
        if (adapted) {
          postRenderHtml({
            cv: adapted,
            highlight_changes: false,
            selection_a4: lastSelectionA4 || undefined,
            template_id: tid,
            template_options: opts,
          })
            .then((html) => {
              if (cancelled) return;
              setPreviewHtml(html);
              setModifiedPreviewHtml(html);
            })
            .catch(() => loadInitialPreview(tid, opts));
        } else {
          const plan = adaptTodoPlanRef.current;
          const keepOfferPreview =
            plan?.languageMismatch
            && plan?.outputLanguage === 'offer'
            && (languagePreviewCvRef.current || languagePreviewStatusRef.current === 'loading' || languagePreviewStatusRef.current === 'ready');
          if (!keepOfferPreview) {
            loadInitialPreview(tid, opts);
          }
        }
      });
    return () => { cancelled = true; };
  }, [view, session?.user?.id, onboardingChecked, needsOnboarding, profileRefreshKey, !!lastAdaptedCv, lastSelectionA4]);

  // Restaurer une todo en attente après refresh (persistance légère par plan_id)
  useEffect(() => {
    if (!session?.user?.id || view !== 'cv') return;
    if (lastAdaptedCv || adapting || adaptTodoPlan) return;
    let cancelled = false;
    const key = getPersistedPlanStorageKey();
    if (!key) return;
    let planId = '';
    try {
      planId = (localStorage.getItem(key) || '').trim();
    } catch {
      return;
    }
    if (!planId) return;
    apiGet(`/api/adapt-plan/${encodeURIComponent(planId)}`)
      .then((data) => {
        if (cancelled) return;
        const todo = Array.isArray(data?.todo) ? data.todo : [];
        const mismatch = Boolean(
          data?.language_mismatch
          || shouldPromptLanguageChoice(data?.cv_language, data?.offer_language),
        );
        const restoreLang = resolveAdaptLanguageAutoChoice(mismatch, session?.user?.id);
        setAdaptRunStepIds([]);
        setAdaptStreamRunningStepId(null);
        setAdaptStreamDoneStepIds([]);
        setAdaptTodoPlan({
          planId: data?.plan_id || planId,
          description: data?.description || '',
          todo,
          assistantMessage: data?.assistant_message || 'Plan restauré. Tu peux valider ou ajuster les étapes.',
          cvLanguage: data?.cv_language || null,
          offerLanguage: data?.offer_language || null,
          languageMismatch: mismatch,
          outputLanguage: restoreLang.outputLanguage,
          languageRemembered: restoreLang.remembered,
          documentsContext: data?.documents_context || '',
        });
        setDocumentsContext(data?.documents_context || '');
        setContextDocMeta(Array.isArray(data?.context_documents) ? data.context_documents : []);
        setContextDocStatus(data?.documents_context ? 'ready' : '');
        setLanguagePreviewStatus(mismatch && restoreLang.prompt ? 'idle' : mismatch ? 'idle' : 'ready');
        languagePreviewCvRef.current = null;
        lastLocalizedSourceFpRef.current = '';
        setAnnonce((data?.description || '').trim());
        if (restoreLang.prompt) {
          setAdaptLanguageMeta({
            cvLanguage: data?.cv_language || null,
            offerLanguage: data?.offer_language || null,
          });
          setAdaptLanguageModalOpen(true);
        }
        setChatMessages((prev) => (
          prev.some((m) => m.kind === 'todo_plan')
            ? prev
            : [...prev, { role: 'assistant', content: data?.assistant_message || 'Plan restauré.', kind: 'todo_plan' }]
        ));
      })
      .catch(() => {
        try {
          localStorage.removeItem(key);
        } catch {
          /* ignore */
        }
      });
    return () => { cancelled = true; };
  }, [session?.user?.id, view, lastAdaptedCv, adapting, adaptTodoPlan, getPersistedPlanStorageKey]);

  useEffect(() => {
    if (usage && usage.adaptations_used > 0) setFirstOfferNudgeOpen(false);
  }, [usage?.adaptations_used]);

  // Rappel modale : pas d’adaptation après un délai (navigation sous /app relance le compteur).
  useEffect(() => {
    if (!session?.user?.id || !onboardingChecked || needsOnboarding) return;
    if (!usage || usage.adaptations_used !== 0) return;
    try {
      if (localStorage.getItem(`cv_bot_first_offer_nudge_dismissed_${session.user.id}`) === '1') return;
    } catch {
      return;
    }
    if (!pathname.startsWith('/app')) return;
    const delayMs = 3 * 60 * 1000;
    const t = window.setTimeout(() => setFirstOfferNudgeOpen(true), delayMs);
    return () => window.clearTimeout(t);
  }, [session?.user?.id, onboardingChecked, needsOnboarding, usage?.adaptations_used, pathname]);

  // Synchroniser template/options depuis le localStorage en passant sur l'onglet CV (au cas où modifié depuis Profil)
  useEffect(() => {
    if (view !== 'cv') return;
    try {
      const tid = localStorage.getItem('cv_template_id');
      const topt = localStorage.getItem('cv_template_options');
      if (tid) setTemplateId(tid);
      if (topt) setTemplateOptions(JSON.parse(topt));
    } catch {
      /* ignore localStorage */
    }
  }, [view]);

  useEffect(() => {
    if (supabase && !session) return;
    loadApplications();
    loadApplicationGoal();
  }, [showArchived, session?.user?.id]);

  const loadUsage = async () => {
    try {
      const data = await apiGet('/api/usage');
      setUsage(data);
    } catch {
      setUsage(null);
    }
  };

  useEffect(() => {
    if (supabase && !session) return;
    loadUsage();
  }, [session?.user?.id]);

  useEffect(() => {
    if (!adapting) {
      pendingAdaptResultRef.current = null;
      setAdaptStreamMode(false);
      return;
    }
    if (adaptStreamMode) return;
    const id = setInterval(() => {
      setAdaptStepIndex((i) => Math.min(i + 1, adaptStepLabels.length - 1));
    }, 3800);
    return () => clearInterval(id);
  }, [adapting, adaptStepLabels, adaptStreamMode]);

  // Quand l’API a fini et l’animation est sur « Finalisation », on applique le résultat et on arrête
  useEffect(() => {
    if (!apiAdaptDone || adaptStepIndex !== adaptStepLabels.length - 1 || !adapting) return;
    const pending = pendingAdaptResultRef.current;
    if (pending) {
      if (pending.cv) setLastAdaptedCv(pending.cv);
      setAdaptLiveCv(null);
      if (pending.adaptation_id != null) setLastAdaptationId(pending.adaptation_id);
      if (pending.selection_a4 !== undefined) setLastSelectionA4(pending.selection_a4);
      if (pending.rapport !== undefined) setRapport(pending.rapport);
      if (pending.rapportBefore !== undefined) setRapportBefore(pending.rapportBefore);
      if (pending.exportBlockVisible) setExportBlockVisible(true);
      setPreviewVariant('modified');
      if (pending.previewHtml) setPreviewHtml(pending.previewHtml);
      if (pending.modifiedPreviewHtml) {
        suppressAdaptedPreviewRef.current = true;
        setModifiedPreviewHtml(pending.modifiedPreviewHtml);
      }
      // AXE-1303 : chaque itération (adaptation, affinage) répond dans le chat, avec son CV
      // pour pouvoir la relancer ou y revenir. La notice de langue (AXE-357) est dans le résumé.
      if (pending.cv) {
        setChatMessages((prev) => [...prev, {
          role: 'assistant',
          kind: 'result',
          content: pending.summary || 'Ton CV est prêt.',
          cv: pending.cv,
          iteration: pending.iteration || null,
        }]);
      }
      if (pending.baseCv != null) setLastBaseCv(pending.baseCv);
      if (pending.export_hints != null && pending.adaptation_id != null) {
        exportHintsRef.current = { ...pending.export_hints, adaptation_id: pending.adaptation_id };
      } else if (pending.adaptation_id != null) {
        exportHintsRef.current = {
          adaptation_id: pending.adaptation_id,
          poste: '',
          entreprise: '',
          entreprise_confidence: 0,
        };
      }
      entrepriseFieldTouchedRef.current = false;
      if (pending.export_hints) {
        setPosteNom((p) => ((p && p.trim()) ? p : (pending.export_hints.poste || '')));
        setEntrepriseNom((e) => ((e && e.trim()) ? e : (pending.export_hints.entreprise || '')));
      }
      loadApplications();
      loadUsage();
      pendingAdaptResultRef.current = null;
      if (openPhase2AfterFirstAdaptRef.current) {
        openPhase2AfterFirstAdaptRef.current = false;
        bumpPostFirstAdaptTour();
      }
    } else {
      openPhase2AfterFirstAdaptRef.current = false;
    }
    setAdapting(false);
  }, [apiAdaptDone, adaptStepIndex, adapting, bumpPostFirstAdaptTour]);

  const handlePreviewCvEdit = useCallback((nextCv) => {
    if (nextCv) setLastAdaptedCv(nextCv);
  }, []);

  // Scroll vers la réponse / animation quand on lance un prompt
  useEffect(() => {
    if (adapting || adaptPlanLoading || chatMessages.length > 0) {
      const t = requestAnimationFrame(() => {
        chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
      return () => cancelAnimationFrame(t);
    }
  }, [adapting, adaptPlanLoading, chatMessages.length]);

  useEffect(() => {
    if (!atsScoreOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setAtsScoreOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [atsScoreOpen]);

  // Ajuster l’échelle du preview CV pour tout voir sans scroll horizontal

  useEffect(() => {
    if (supabase && !session) return;
    if (view === 'candidatures') loadApplications();
  }, [view, session?.user?.id]);

  const openApplicationDetail = (id) => {
    setApplicationDetailId(id);
  };

  const closeApplicationDetail = () => {
    setApplicationDetailId(null);
  };

  const runPlannedAdaptation = async ({
    description,
    selectedStepIds,
    source = 'chat_send',
    planId = null,
    outputLanguage = 'cv',
    documentsContext: runDocumentsContext = '',
    regenerate = false,
  }) => {
    try {
      adaptRunAbortRef.current?.abort();
    } catch (_) { /* ignore */ }
    adaptRunGenRef.current += 1;
    const myRunId = adaptRunGenRef.current;
    adaptActiveRunIdRef.current = myRunId;
    adaptRunAbortRef.current = new AbortController();
    const adaptSignal = adaptRunAbortRef.current.signal;
    openPhase2AfterFirstAdaptRef.current = true;
    setAdapting(true);
    setAdaptStreamMode(true);
    setAdaptRating(null);
    setApiAdaptDone(false);
    setAdaptStepIndex(0);
    setAdaptLiveCv(null);
    setAdaptStreamRunningStepId(null);
    setAdaptStreamDoneStepIds([]);
    const selected = Array.isArray(selectedStepIds) ? selectedStepIds : [];
    setAdaptRunStepIds(selected);
    const labels = (adaptTodoPlan?.todo || [])
      .filter((s) => selected.includes(s.id))
      .map((s) => s.title)
      .filter(Boolean);
    setAdaptStepLabels(labels.length > 0 ? [...labels, 'Finalisation'] : ['Adaptation', 'Finalisation']);
    try {
      setAnnonce(description);
      trackEvent('job_description_pasted', { word_count: description.split(/\s+/).length, source });
      let streamedData = null;
      /** HTML complet du dernier segment de preview (chaque étape + final) - appliqué à l’iframe à chaque fin de segment. */
      let lastStreamPreviewHtml = '';
      let previewAccum = '';
      let previewPartialTimer = null;
      let streamStepLabels = [];
      await apiPostStream('/api/adapt-run-stream', {
        description,
        titre: posteNom || undefined,
        entreprise: entrepriseNom || undefined,
        plan_id: planId || undefined,
        documents_context: runDocumentsContext || undefined,
        selected_step_ids: selected,
        output_language: outputLanguage === 'offer' ? 'offer' : 'cv',
        regenerate: regenerate || undefined,
        ...templateParams,
      }, {
        signal: adaptSignal,
        timeoutMs: ADAPT_RUN_TIMEOUT_MS,
        onMessage: (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'started' && Array.isArray(msg.step_labels) && msg.step_labels.length > 0) {
            streamStepLabels = msg.step_labels;
            setAdaptStepLabels(msg.step_labels);
            setAdaptStepIndex(0);
            return;
          }
          if (msg.type === 'step_started' && Number.isInteger(msg.step_index)) {
            const idx = Math.max(0, Number(msg.step_index));
            setAdaptStepIndex((prev) => Math.max(prev, idx));
            if (msg.step_id) setAdaptStreamRunningStepId(String(msg.step_id));
            return;
          }
          if (msg.type === 'step_done' && Number.isInteger(msg.step_index)) {
            const next = Math.max(0, Number(msg.step_index) + 1);
            setAdaptStepIndex((prev) => Math.max(prev, next));
            if (msg.step_id) {
              setAdaptStreamDoneStepIds((prev) => (prev.includes(String(msg.step_id)) ? prev : [...prev, String(msg.step_id)]));
              setAdaptStreamRunningStepId(null);
            }
            if (msg.cv && typeof msg.cv === 'object') {
              setAdaptLiveCv(msg.cv);
              setPreviewVariant('modified');
            }
            return;
          }
          if (msg.type === 'preview_begin') {
            previewAccum = '';
            return;
          }
          if (msg.type === 'progress' && Number.isInteger(msg.step_index)) {
            const idx = Math.max(0, Number(msg.step_index));
            setAdaptStepIndex((prev) => Math.max(prev, idx));
            return;
          }
          if (msg.type === 'result' && msg.data) {
            streamedData = msg.data;
            return;
          }
          if (msg.type === 'preview_chunk') {
            if (msg.chunk) previewAccum += String(msg.chunk);
            if (msg.done) {
              if (previewPartialTimer) {
                clearTimeout(previewPartialTimer);
                previewPartialTimer = null;
              }
              lastStreamPreviewHtml = previewAccum;
              previewAccum = '';
              if (adaptActiveRunIdRef.current === myRunId && lastStreamPreviewHtml) {
                setPreviewVariant('modified');
                setModifiedPreviewHtml(lastStreamPreviewHtml);
              }
            } else if (previewAccum.length > 400) {
              /* Construction progressive du HTML (effet « réécriture ») sans bloquer le thread. */
              if (previewPartialTimer) clearTimeout(previewPartialTimer);
              previewPartialTimer = window.setTimeout(() => {
                previewPartialTimer = null;
                if (adaptActiveRunIdRef.current !== myRunId) return;
                setPreviewVariant('modified');
                setModifiedPreviewHtml(previewAccum);
              }, 48);
            }
            return;
          }
          if (msg.type === 'error') {
            const err = new Error(msg.detail || 'Erreur.');
            err.status = msg.status;
            throw err;
          }
        },
      });
      const data = streamedData;
      if (!data) throw new Error("Le flux d'adaptation s'est terminé sans résultat.");
      let baseCv = null;
      try {
        baseCv = await apiGet('/api/cv');
      } catch {
        /* fallback: lastBaseCv */
      }
      const html = lastStreamPreviewHtml || await postRenderHtml({
        ...templateParams,
        cv: data.cv,
        base_cv: baseCv ?? lastBaseCv ?? undefined,
        highlight_changes: true,
        selection_a4: data.selection_a4 || undefined,
      });
      const selectedSteps = Array.isArray(data?.todo_selected_steps) ? data.todo_selected_steps : selected;
      const touchedSections = [];
      if (selectedSteps.includes('rewrite_resume')) touchedSections.push('résumé');
      if (selectedSteps.includes('rewrite_experiences')) touchedSections.push('expériences');
      if (selectedSteps.includes('optimize_ats')) touchedSections.push('ATS');
      const sectionsText = touchedSections.length ? `Sections modifiées : ${touchedSections.join(', ')}.` : '';
      const summaryBase = data.rapport?.score_global != null
        ? [`J’ai adapté ton CV à l’offre (adéquation ${data.rapport.score_global}/100).`, sectionsText, 'Dis-moi ce que tu veux ajuster, ou télécharge-le.'].filter(Boolean).join(' ')
        : ['J’ai adapté ton CV à l’offre.', sectionsText, 'Dis-moi ce que tu veux ajuster, ou télécharge-le.'].filter(Boolean).join(' ');
      const summary = withAdaptLanguageNotice(
        summaryBase,
        data.cv_language,
        data.offer_language,
        data.output_language,
      );
      setSourceOffreValue('');
      pendingAdaptResultRef.current = {
        cv: data.cv,
        adaptation_id: data.adaptation_id || null,
        selection_a4: data.selection_a4 || null,
        rapport: data.rapport || {},
        rapportBefore: data.rapport_before || null,
        export_hints: data.export_hints || null,
        exportBlockVisible: true,
        previewHtml: '',
        modifiedPreviewHtml: html,
        summary,
        iteration: { type: 'adapt' },
        baseCv: baseCv ?? lastBaseCv ?? undefined,
      };
      const labelsLen = streamStepLabels.length > 0 ? streamStepLabels.length : adaptStepLabels.length;
      setAdaptStepIndex((labelsLen > 0 ? labelsLen - 1 : 0));
      setApiAdaptDone(true);
      setAdaptTodoLastAction('');
      setLastAdaptRunConfig({
        description,
        selectedStepIds: selectedSteps,
        source: 'redo_available',
        documentsContext: runDocumentsContext || '',
        planId: planId || null,
        outputLanguage,
      });
      try {
        const key = getPersistedPlanStorageKey();
        if (key) localStorage.removeItem(key);
      } catch {
        /* ignore localStorage */
      }
      try {
        const draftKey = getAdaptDraftStorageKey();
        if (draftKey) localStorage.removeItem(draftKey);
      } catch {
        /* ignore localStorage */
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        if (adaptActiveRunIdRef.current !== myRunId) return;
        setAdaptStreamMode(false);
        setAdaptStreamRunningStepId(null);
        setAdaptStreamDoneStepIds([]);
        setAdaptLiveCv(null);
        openPhase2AfterFirstAdaptRef.current = false;
        // Arrêt demandé (bouton « Arrêter ») : rien n'est sauvegardé côté serveur, donc rien n'est compté.
        if (adaptSignal.aborted) {
          setChatMessages((prev) => [...prev, { role: 'assistant', kind: 'adapt_stopped', content: ADAPT_STOPPED_MESSAGE }]);
        }
        setAdapting(false);
        return;
      }
      setApiAdaptDone(false);
      setAdaptStreamMode(false);
      pendingAdaptResultRef.current = null;
      openPhase2AfterFirstAdaptRef.current = false;
      if (regenerate && e.status === 402) {
        // Relances gratuites épuisées pour cette offre (AXE-1303) : ce n'est ni une panne ni le quota.
        setChatMessages((prev) => [...prev, { role: 'assistant', content: REGENERATE_FREE_CAP_MESSAGE }]);
        setUpgradeModalVisible(true);
        setAdapting(false);
        return;
      }
      if (e.status === 402 || (e.status === 403 && (e.message || '').toLowerCase().includes('plafond')) || (e.message && e.message.includes('épuisé'))) {
        setUpgradeModalVisible(true);
      } else {
        setError(e.message || "Erreur.");
      }
      setChatMessages((prev) => [...prev, { role: 'assistant', content: 'Désolé, une erreur s\'est produite. ' + (e.message || '') }]);
      setAdapting(false);
    }
  };

  const handleRemoveTodoStep = (stepId) => {
    setAdaptTodoPlan((prev) => {
      if (!prev) return prev;
      const nextTodo = (prev.todo || []).filter((step) => step.id !== stepId);
      const selected = nextTodo.map((s) => s.id);
      if (prev.planId) {
        apiPatch(`/api/adapt-plan/${encodeURIComponent(prev.planId)}`, { selected_step_ids: selected }).catch(() => {
          /* ignore */
        });
      }
      const removed = (prev.todo || []).find((s) => s.id === stepId);
      setAdaptTodoLastAction(`Retirée: ${removed?.title || stepId}`);
      return { ...prev, todo: nextTodo };
    });
  };

  const applyLanguagePreview = async (choice, planOverride = null) => {
    const plan = planOverride || adaptTodoPlan;
    const seq = languagePreviewSeqRef.current + 1;
    languagePreviewSeqRef.current = seq;
    const policy = choice === 'offer' ? 'offer' : 'cv';
    if (policy === 'cv') {
      languagePreviewCvRef.current = null;
      lastLocalizedSourceFpRef.current = localizationSourceFingerprint(lastBaseCv);
      const html = originalPreviewHtml || previewHtmlFallback;
      if (html) {
        setPreviewHtml(html);
        setModifiedPreviewHtml(html);
      } else {
        loadInitialPreview();
      }
      setLanguagePreviewStatus('ready');
      const copy = adaptLanguagePreviewCopy(plan?.cvLanguage, plan?.offerLanguage, 'cv', 'ready');
      if (copy?.title) setAdaptTodoLastAction(copy.title);
      apiPost('/api/adapt-localize', {
        description: plan?.description || annonce,
        titre: posteNom || undefined,
        entreprise: entrepriseNom || undefined,
        plan_id: plan?.planId || undefined,
        output_language: 'cv',
        preview_seq: seq,
      }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS }).catch(() => {
        /* ignore : l'aperçu source est déjà restauré */
      });
      return;
    }
    setLanguagePreviewStatus('loading');
    const sourceFpAtStart = localizationSourceFingerprint(lastBaseCv);
    lastLocalizedSourceFpRef.current = sourceFpAtStart;
    try {
      const data = await apiPost('/api/adapt-localize', {
        description: plan?.description || annonce,
        titre: posteNom || undefined,
        entreprise: entrepriseNom || undefined,
        plan_id: plan?.planId || undefined,
        output_language: 'offer',
        preview_seq: seq,
      }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS });
      if (seq !== languagePreviewSeqRef.current) return;
      const cv = data?.cv;
      if (!cv || typeof cv !== 'object') {
        throw new Error("Aperçu langue indisponible.");
      }
      languagePreviewCvRef.current = cv;
      lastLocalizedSourceFpRef.current = sourceFpAtStart;
      const html = await postRenderHtml({
        cv,
        base_cv: lastBaseCv || undefined,
        highlight_changes: false,
        ...templateParams,
      });
      if (seq !== languagePreviewSeqRef.current) return;
      setPreviewHtml(html);
      setModifiedPreviewHtml(html);
      setPreviewVariant('modified');
      setLanguagePreviewStatus('ready');
      const copy = adaptLanguagePreviewCopy(plan?.cvLanguage, plan?.offerLanguage, 'offer', 'ready');
      if (copy?.title) setAdaptTodoLastAction(copy.title);
    } catch (e) {
      if (seq !== languagePreviewSeqRef.current) return;
      setLanguagePreviewStatus('error');
      setAdaptTodoLastAction(e.message || "Impossible de préparer l'aperçu dans cette langue.");
    }
  };

  const applyAdaptLanguageChoice = (policy, options = {}) => {
    const choice = policy === 'offer' ? 'offer' : 'cv';
    const remember = Boolean(options?.remember);
    const uid = session?.user?.id;
    if (remember) setAdaptLanguagePreference(uid, choice);
    else clearAdaptLanguagePreference(uid);
    setAdaptLanguageModalOpen(false);
    setAdaptTodoPlan((prev) => (prev ? { ...prev, outputLanguage: choice, languageRemembered: remember } : prev));
    const pending = pendingAdaptAfterLanguageRef.current;
    pendingAdaptAfterLanguageRef.current = null;
    if (pending?.type === 'setup') {
      runDirectAdaptFromSetup({ ...pending, outputLanguage: choice });
      return;
    }
    applyLanguagePreview(choice);
  };

  const forgetStoredLanguageChoice = () => {
    clearAdaptLanguagePreference(session?.user?.id);
    setAdaptTodoPlan((prev) => (prev ? { ...prev, languageRemembered: false } : prev));
  };

  const openAdaptLanguageDialog = () => {
    const plan = adaptTodoPlan;
    if (!plan) return;
    setAdaptLanguageMeta({
      cvLanguage: plan.cvLanguage,
      offerLanguage: plan.offerLanguage,
    });
    setAdaptLanguageModalOpen(true);
  };

  useEffect(() => {
    if (!adaptTodoPlan?.languageMismatch || !adaptTodoPlan.languageRemembered) return undefined;
    if (!adaptTodoPlan.outputLanguage || lastAdaptedCv) return undefined;
    if (languagePreviewStatus !== 'idle') return undefined;
    applyLanguagePreview(adaptTodoPlan.outputLanguage);
    return undefined;
  }, [adaptTodoPlan, languagePreviewStatus, lastAdaptedCv]);

  applyLanguagePreviewRef.current = applyLanguagePreview;

  useEffect(() => {
    if (!adaptTodoPlan?.languageMismatch) return undefined;
    if (adaptTodoPlan.outputLanguage !== 'offer' || lastAdaptedCv || adapting) return undefined;
    const fp = localizationSourceFingerprint(lastBaseCv);
    if (!fp || fp === lastLocalizedSourceFpRef.current) return undefined;
    if (languagePreviewStatus === 'loading') return undefined;
    const timer = window.setTimeout(() => {
      const latest = localizationSourceFingerprint(lastBaseCv);
      if (!latest || latest === lastLocalizedSourceFpRef.current) return;
      applyLanguagePreviewRef.current?.('offer');
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    lastBaseCv,
    adaptTodoPlan?.languageMismatch,
    adaptTodoPlan?.outputLanguage,
    lastAdaptedCv,
    adapting,
    languagePreviewStatus,
  ]);

  const runDirectAdaptFromSetup = async ({ fiche, pos, ent, userPreview, outputLanguage = 'cv' }) => {
    setAdapting(true);
    try {
      const data = await apiPost('/api/adapt', {
        description: fiche,
        titre: pos || undefined,
        entreprise: ent || undefined,
        output_language: outputLanguage === 'offer' ? 'offer' : 'cv',
        ...templateParams,
      }, { timeoutMs: ADAPT_RUN_TIMEOUT_MS });
      setLastAdaptedCv(data.cv);
      setLastAdaptationId(data.adaptation_id || null);
      if (data.export_hints && data.adaptation_id) {
        exportHintsRef.current = { ...data.export_hints, adaptation_id: data.adaptation_id };
      } else if (data.adaptation_id) {
        exportHintsRef.current = {
          adaptation_id: data.adaptation_id,
          poste: '',
          entreprise: '',
          entreprise_confidence: 0,
        };
      }
      entrepriseFieldTouchedRef.current = false;
      if (data.export_hints) {
        setPosteNom((p) => ((p && p.trim()) ? p : (data.export_hints.poste || '')));
        setEntrepriseNom((e) => ((e && e.trim()) ? e : (data.export_hints.entreprise || '')));
      }
      setLastSelectionA4(data.selection_a4 || null);
      setRapport(data.rapport || {});
      setRapportBefore(data.rapport_before || null);
      setExportBlockVisible(true);
      setPreviewVariant('modified');
      loadApplications();
      loadUsage();
      let baseCv = null;
      try {
        baseCv = await apiGet('/api/cv');
      } catch {
        /* ignore */
      }
      if (baseCv) setLastBaseCv(baseCv);
      const html = await postRenderHtml({
        ...templateParams,
        cv: data.cv,
        base_cv: baseCv ?? undefined,
        highlight_changes: true,
        selection_a4: data.selection_a4 || undefined,
      });
      setPreviewHtml(html);
      setModifiedPreviewHtml(html);
      const summary = withAdaptLanguageNotice(
        data.rapport?.score_global != null
          ? `CV adapté (score ${data.rapport.score_global}/100). Tu peux affiner en envoyant un autre message.`
          : 'CV adapté. Envoie un message pour affiner ou clique sur le texte pour éditer.',
        data.cv_language,
        data.offer_language,
        data.output_language,
      );
      setChatMessages([{ role: 'user', content: userPreview }, { role: 'assistant', content: summary }]);
      if (openPhase2AfterFirstAdaptRef.current) {
        openPhase2AfterFirstAdaptRef.current = false;
        bumpPostFirstAdaptTour();
      }
    } catch (e) {
      openPhase2AfterFirstAdaptRef.current = false;
      if (e.status === 402 || (e.status === 403 && (e.message || '').toLowerCase().includes('plafond')) || (e.message && e.message.includes('épuisé'))) {
        setUpgradeModalVisible(true);
      } else {
        showError(e.message || "Erreur lors de l'adaptation.");
      }
      setChatMessages([
        { role: 'user', content: userPreview },
        { role: 'assistant', content: 'Erreur : ' + (e.message || '') },
      ]);
    } finally {
      setAdapting(false);
    }
  };

  const handleRunTodoPlan = async () => {
    if (!adaptTodoPlan || adapting) return;
    const selected = (adaptTodoPlan.todo || []).map((s) => s.id);
    if (!selected.length) {
      setError('Active au moins une étape avant de lancer.');
      return;
    }
    if (adaptTodoPlan.languageMismatch && !adaptTodoPlan.outputLanguage) {
      openAdaptLanguageDialog();
      return;
    }
    if (
      adaptTodoPlan.languageMismatch
      && adaptTodoPlan.outputLanguage === 'offer'
      && languagePreviewStatus !== 'ready'
      && !adaptTodoPlan.languageRemembered
    ) {
      if (languagePreviewStatus !== 'loading') {
        applyLanguagePreview('offer');
      }
      return;
    }
    await runPlannedAdaptation({
      description: adaptTodoPlan.description,
      selectedStepIds: selected,
      source: 'todo_confirm',
      planId: adaptTodoPlan.planId || null,
      outputLanguage: adaptTodoPlan.outputLanguage || 'cv',
      documentsContext: adaptTodoPlan.documentsContext || documentsContext,
    });
  };

  const uploadContextFiles = async (files) => {
    const seq = contextUploadSeqRef.current + 1;
    contextUploadSeqRef.current = seq;
    setContextDocStatus('uploading');
    setContextDocError('');
    const form = new FormData();
    files.forEach((file) => form.append('files', file));
    try {
      const data = await apiPostFormData('/api/adapt-documents', form);
      if (contextUploadSeqRef.current !== seq) return null;
      const documents = Array.isArray(data?.documents) ? data.documents : [];
      setDocumentsContext(data?.documents_context || '');
      setContextDocMeta(files.map((file, index) => ({
        filename: documents[index]?.filename || file.name,
        chars: documents[index]?.chars,
        localName: file.name,
        localSize: file.size,
      })));
      setContextDocStatus('ready');
      return data;
    } catch (e) {
      if (contextUploadSeqRef.current !== seq) return null;
      setContextDocStatus('');
      setContextDocError(e.message || 'Impossible d’ajouter le document.');
      throw e;
    }
  };

  const addContextFiles = async (list) => {
    const picked = Array.from(list || []);
    if (!picked.length) return;
    const previous = contextFilesRef.current;
    const merged = [...previous];
    let blocked = '';
    for (const file of picked) {
      const message = adaptContextFileError(file, merged.length);
      if (message) {
        blocked = message;
        break;
      }
      if (merged.some((item) => item.name === file.name && item.size === file.size)) continue;
      merged.push(file);
    }
    if (merged.length === previous.length) {
      if (blocked) {
        setContextDocError(blocked);
        setContextDocStatus('');
      }
      return;
    }
    contextFilesRef.current = merged;
    setContextFiles(merged);
    try {
      const uploaded = await uploadContextFiles(merged);
      if (uploaded && blocked) setContextDocError(blocked);
    } catch {
      contextFilesRef.current = previous;
      setContextFiles(previous);
    }
  };

  const removeContextFile = async (index) => {
    const previous = contextFilesRef.current;
    const next = previous.filter((_file, fileIndex) => fileIndex !== index);
    contextFilesRef.current = next;
    setContextFiles(next);
    setContextDocError('');
    if (!previous.length) {
      const current = contextDocMeta.filter((_doc, docIndex) => docIndex !== index);
      const removed = contextDocMeta[index];
      setContextDocMeta(current);
      if (!current.length) {
        setDocumentsContext('');
        setContextDocStatus('');
      } else if (removed?.filename) {
        setDocumentsContext((text) => String(text || '')
          .split(/\n(?=### )/)
          .filter((part) => !part.startsWith(`### ${removed.filename}`))
          .join('\n'));
      }
      return;
    }
    if (!next.length) {
      setDocumentsContext('');
      setContextDocMeta([]);
      setContextDocStatus('');
      return;
    }
    try {
      await uploadContextFiles(next);
    } catch {
      contextFilesRef.current = previous;
      setContextFiles(previous);
    }
  };

  const handleChatSend = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || adapting || adaptPlanLoading || contextDocStatus === 'uploading') return;
    // AXE-1723 : sans expérience ni formation, l'IA n'a rien à adapter. L'offre reste dans le champ.
    if (!lastAdaptedCv && !adaptTodoPlan && profileTooEmptyToAdapt(lastBaseCv)) {
      cvChatComposerRef.current?.setValue(text);
      setEmptyProfileBlocked(true);
      return;
    }
    const attachedNames = (contextDocMeta.length ? contextDocMeta : contextFiles)
      .map((doc) => doc.filename || doc.name)
      .filter(Boolean);
    setChatMessages((prev) => [...prev, { role: 'user', content: text, attachments: attachedNames }]);
    hideError();
    if (!lastAdaptedCv) {
      if (adaptTodoPlan) {
        setChatMessages((prev) => [...prev, { role: 'assistant', content: "Valide d'abord la todo (ou démarre une nouvelle candidature)." }]);
        return;
      }
      trackEvent('adapt_cta_clicked', {
        source: 'chat_send',
        desc_word_count: text.split(/\s+/).filter(Boolean).length,
      });
      setAdaptPlanLoading(true);
      try {
        const plan = await apiPost('/api/adapt-plan', {
          description: text,
          titre: posteNom || undefined,
          entreprise: entrepriseNom || undefined,
          documents_context: documentsContext || undefined,
        }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS });
        const todo = Array.isArray(plan?.todo) ? plan.todo : [];
        const mismatch = Boolean(
          plan?.language_mismatch
          || shouldPromptLanguageChoice(plan?.cv_language, plan?.offer_language),
        );
        const autoLang = resolveAdaptLanguageAutoChoice(mismatch, session?.user?.id);
        setAnnonce(text);
        setAdaptRunStepIds([]);
        setAdaptStreamRunningStepId(null);
        setAdaptStreamDoneStepIds([]);
        const cited = attachedNames.some((name) => String(plan?.assistant_message || '').includes(name));
        const readLine = attachedNames.length && !cited
          ? `J'ai lu ${attachedNames.map((name) => `« ${name} »`).join(', ')}.`
          : '';
        const assistantMessage = [readLine, plan?.assistant_message || "Voici un plan d'adaptation. Ajuste les étapes puis valide."]
          .filter(Boolean)
          .join(' ');
        setAdaptTodoPlan({
          planId: plan?.plan_id || null,
          description: text,
          todo,
          assistantMessage,
          cvLanguage: plan?.cv_language || null,
          offerLanguage: plan?.offer_language || null,
          languageMismatch: mismatch,
          outputLanguage: autoLang.outputLanguage,
          languageRemembered: autoLang.remembered,
          documentsContext,
          attachments: attachedNames,
        });
        contextFilesRef.current = [];
        setContextFiles([]);
        setContextDocMeta([]);
        setContextDocStatus('');
        setContextDocError('');
        setLanguagePreviewStatus(mismatch ? 'idle' : 'ready');
        languagePreviewCvRef.current = null;
        lastLocalizedSourceFpRef.current = '';
        setChatMessages((prev) => [...prev, {
          role: 'assistant',
          content: assistantMessage,
          kind: 'todo_plan',
        }]);
        if (autoLang.prompt) {
          setAdaptLanguageMeta({
            cvLanguage: plan?.cv_language || null,
            offerLanguage: plan?.offer_language || null,
          });
          setAdaptLanguageModalOpen(true);
        }
        try {
          const key = getPersistedPlanStorageKey();
          if (key && plan?.plan_id) localStorage.setItem(key, String(plan.plan_id));
        } catch {
          /* ignore localStorage */
        }
        try {
          const draftKey = getAdaptDraftStorageKey();
          if (draftKey) localStorage.removeItem(draftKey);
        } catch {
          /* ignore localStorage */
        }
      } catch (e) {
        if (e.status === 402 || (e.status === 403 && (e.message || '').toLowerCase().includes('plafond')) || (e.message && e.message.includes('épuisé'))) {
          setUpgradeModalVisible(true);
        } else {
          setError(e.message || "Erreur.");
        }
        setChatMessages((prev) => [...prev, { role: 'assistant', content: 'Désolé, une erreur s\'est produite. ' + (e.message || '') }]);
      } finally {
        setAdaptPlanLoading(false);
      }
      return;
    }
    await runRefine({ fromCv: lastAdaptedCv, instruction: text, docsContext: documentsContext });
  };

  /** Affinage par message (et sa relance, AXE-1303) : part toujours du CV d'avant l'itération. */
  const runRefine = async ({ fromCv, instruction: text, docsContext = '' }) => {
    // Sans remise à zéro, l'état « fini » de l'itération d'avant clôt l'affinage avant la réponse de l'API.
    setApiAdaptDone(false);
    setAdaptStepIndex(0);
    setAdapting(true);
    setAdaptStepLabels(['Analyse de la demande', 'Application des modifications', 'Finalisation']);
    try {
      const data = await apiPost('/api/adapt-refine', {
        cv: fromCv,
        instruction: text,
        documents_context: docsContext || undefined,
      }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS });
      contextFilesRef.current = [];
      setContextFiles([]);
      setContextDocMeta([]);
      setDocumentsContext('');
      setContextDocStatus('');
      setContextDocError('');
      if (lastAdaptationId) {
        try {
          const patch = { full_cv: data.cv, keep_previous_version: true };
          if (lastSelectionA4 && typeof lastSelectionA4 === 'object') {
            patch.selection_a4 = lastSelectionA4;
          }
          cvPatchRef.current = apiPatch(`/api/applications/${encodeURIComponent(lastAdaptationId)}`, patch);
          await cvPatchRef.current;
        } catch (persistErr) {
          showError(persistErr.message || 'CV affiné en local - enregistrement serveur incomplet. Réessaie ou exporte le dossier.');
        }
      }
      const html = await postRenderHtml({
        ...templateParams,
        cv: data.cv,
        base_cv: lastBaseCv || undefined,
        highlight_changes: false,
        selection_a4: undefined,
      });
      pendingAdaptResultRef.current = {
        cv: data.cv,
        adaptation_id: lastAdaptationId,
        selection_a4: null,
        rapport,
        rapportBefore: null,
        exportBlockVisible: exportBlockVisible,
        previewHtml: html,
        modifiedPreviewHtml: html,
        summary: (() => {
          const touched = [];
          if (data?.tweaks?.resume) touched.push('résumé');
          if (Array.isArray(data?.tweaks?.experiences) && data.tweaks.experiences.length) touched.push('expériences');
          if (data?.tweaks?.mots_cles_cache) touched.push('ATS');
          const sectionText = touched.length ? ` Sections modifiées : ${touched.join(', ')}.` : '';
          return `C’est fait.${sectionText} Tu peux continuer à affiner ou télécharger le CV.`;
        })(),
        iteration: { type: 'refine', fromCv, instruction: text, docsContext },
        baseCv: lastBaseCv ?? undefined,
      };
      setApiAdaptDone(true);
    } catch (e) {
      setApiAdaptDone(false);
      pendingAdaptResultRef.current = null;
      if (e.status === 402 || (e.status === 403 && (e.message || '').toLowerCase().includes('plafond')) || (e.message && e.message.includes('épuisé'))) {
        setUpgradeModalVisible(true);
      } else {
        setError(e.message || "Erreur.");
      }
      setChatMessages((prev) => [...prev, { role: 'assistant', content: 'Désolé, une erreur s\'est produite. ' + (e.message || '') }]);
      setAdapting(false);
    }
  };

  const handleSaveCvEdits = (editedCv) => {
    if (!editedCv) return;
    setLastAdaptedCv(editedCv);
    postRenderHtml({
      ...templateParams,
      cv: editedCv,
      base_cv: lastBaseCv || undefined,
      highlight_changes: false,
      selection_a4: lastSelectionA4 || undefined,
    })
      .then((html) => { setPreviewHtml(html); setModifiedPreviewHtml(html); })
      .catch(() => {
        /* ignore */
      });
    setCvEditPanelOpen(false);
  };

  /** Revenir à une itération précédente (AXE-1303) : le CV remplacé reste dans les versions côté serveur. */
  const restoreCvVersion = (cv) => {
    if (!cv || adapting) return;
    handleSaveCvEdits(cv);
    if (lastAdaptationId) {
      cvPatchRef.current = apiPatch(`/api/applications/${encodeURIComponent(lastAdaptationId)}`, { full_cv: cv, keep_previous_version: true })
        .catch((err) => showError(err.message || 'Version rétablie ici, mais pas enregistrée. Réessaie.'));
    }
    trackEvent('adapt_version_restored', { adaptation_id: lastAdaptationId });
  };

  /** Relancer une itération qui ne plaît pas (AXE-1303) : même demande, même CV de départ. */
  const regenerateIteration = (iteration) => {
    if (!iteration || adapting) return;
    trackEvent('adapt_iteration_regenerated', { type: iteration.type, adaptation_id: lastAdaptationId });
    if (iteration.type === 'refine') {
      runRefine({ fromCv: iteration.fromCv, instruction: iteration.instruction, docsContext: iteration.docsContext });
    } else if (lastAdaptRunConfig) {
      runPlannedAdaptation({ ...lastAdaptRunConfig, source: 'regenerate', regenerate: true });
    }
  };

  const [proModalVisible, setProModalVisible] = useState(false);

  // Retour Stripe (abo Pro) : URL nettoyée + rafraîchissement plan (webhook peut prendre quelques secondes)
  useEffect(() => {
    if (!session || authLoading || !pathname.startsWith('/app')) return;
    const params = new URLSearchParams(location.search);
    const isProSuccess = params.get('success') === 'pro';
    const isCheckoutCancel = params.get('cancel') === 'checkout';
    if (!isProSuccess && !isCheckoutCancel) return;
    params.delete('success');
    params.delete('cancel');
    const qs = params.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
    if (!isProSuccess) return;
    // Pas d'annulation au nettoyage : le navigate ci-dessus relance l'effet et coupait l'attente du
    // statut Pro dès le départ (AXE-1305). La boucle s'arrête seule (Pro reçu ou 10 s).
    (async () => {
      for (let i = 0; i < 20; i++) {
        try {
          const data = await apiGet('/api/usage');
          setUsage(data);
          if (data?.plan === 'pro') {
            setProModalVisible(true);
            break;
          }
        } catch (_) { /* ignore */ }
        await new Promise((r) => setTimeout(r, 500));
      }
    })();
  }, [session, authLoading, pathname, location.search, navigate]);

  const handleUpgradeClick = () => {
    setProModalVisible(true);
  };

  const handleStartCheckout = async (period, immediateStart) => {
    setCheckoutLoading(true);
    try {
      const { url } = await apiPost('/api/create-checkout-session', { period: period || 'monthly', immediate_start: immediateStart === true });
      if (url) window.location.href = url;
      else setError('Impossible de créer la session de paiement.');
    } catch (e) {
      setError(e.message || 'Paiement non disponible.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Écran Passer en Pro (AXE-1509) : quota, plafond, relance, menu compte et Paramètres.
  const upgradeScreenOpen = upgradeModalVisible || (proModalVisible && usage?.plan !== 'pro');
  const closeUpgradeScreen = useCallback(() => {
    setUpgradeModalVisible(false);
    setProModalVisible(false);
  }, []);

  const handleManageSubscriptionClick = () => {
    setManageSubscriptionModalOpen(true);
  };

  const handleManageSubscriptionConfirm = async () => {
    setCheckoutLoading(true);
    setManageSubscriptionModalOpen(false);
    if (cancelReason || cancelReasonText.trim()) {
      try {
        await apiPost('/api/cancel-feedback', { reason: cancelReason, comment: cancelReasonText.trim() });
      } catch (_) { /* endpoint optionnel */ }
    }
    setCancelReason('');
    setCancelReasonText('');
    try {
      const { url } = await apiPost('/api/create-portal-session', {});
      if (url) window.location.href = url;
      else setError('Impossible d\'accéder au portail de gestion.');
    } catch (e) {
      setError(e.message || 'Ce service n\'est pas disponible pour le moment.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const onPreviewVariantChange = (v) => {
    setPreviewVariant(v);
  };

  const adaptedExportFilename = (titre, ent) => {
    let pattern = '';
    try {
      pattern = localStorage.getItem(STORAGE_PDF_EXPORT_FILENAME_PATTERN) || '';
    } catch (_) { /* ignore */ }
    return buildAdaptedPdfFilename(pattern, {
      prenom: lastAdaptedCv?.prenom,
      nom: lastAdaptedCv?.nom,
      poste: titre,
      entreprise: ent,
    });
  };

  // Export Word (AXE-1137) : avertissement de fidélité, puis même parcours que le PDF (format 'docx').
  const handleDocx = () => {
    if (!lastAdaptedCv) return;
    if (isDocxFidelityNoticeDismissed()) {
      handlePdf('docx');
    } else {
      setDocxNoticeOpen(true);
    }
  };

  const confirmDocxNotice = ({ dontShowAgain = false } = {}) => {
    if (dontShowAgain) dismissDocxFidelityNotice();
    setDocxNoticeOpen(false);
    handlePdf('docx');
  };

  const executePdfDownload = async (templateOptsOverride, titreForPdf, entrepriseForPdf, format = 'pdf') => {
    if (!lastAdaptedCv) return;
    const isDocx = format === 'docx';
    if (isDocx) setDocxExporting(true);
    const preopenedWindow = prepareAppleDownloadWindow();
    const opts = templateOptsOverride ?? templateOptions;
    try {
      const pdfTemplateOptions = { ...opts, show_mots_cles_ats: opts?.show_mots_cles_ats === true };
      const titre = (titreForPdf || '').trim();
      const ent = (entrepriseForPdf || '').trim();
      const pdfFilename = adaptedExportFilename(titre, ent);
      const suggestedFilename = isDocx ? pdfFilename.replace(/\.pdf$/i, '.docx') : pdfFilename;
      let startIn = null;
      try {
        startIn = await getPdfSaveStartInDirectoryHandle();
      } catch (_) { /* ignore */ }
      const exportBody = {
        cv: lastAdaptedCv,
        titre: titre || undefined,
        entreprise: ent || undefined,
        selection_a4: lastSelectionA4 || undefined,
        template_id: templateId,
        template_options: pdfTemplateOptions,
      };
      // Word : /api/cv-export (AXE-330), même CV adapté et même nom que le PDF.
      const { blob } = isDocx
        ? await apiPostBlob('/api/cv-export', {
          ...exportBody,
          format: 'docx',
          ...betaCanvasRenderFieldsForCv(templateId, profileLayoutRef.current, lastBaseCvRef.current, lastAdaptedCv),
        })
        : await postPdfBlob(exportBody);
      await saveBlobWithPreferredMethod(blob, suggestedFilename, { preopenedWindow, startIn });
      const count = parseInt(localStorage.getItem('pdf_export_count') || '0', 10) + 1;
      localStorage.setItem('pdf_export_count', String(count));
      if (lastAdaptationId) {
        try {
          await apiPatch(`/api/applications/${encodeURIComponent(lastAdaptationId)}`, {
            poste: titre,
            entreprise: ent,
          });
        } catch (_) { /* suivi optionnel */ }
        loadApplications().then(() => {
          setJustAddedAppId(lastAdaptationId);
          navigate(APP_ROUTES.candidatures);
          setTimeout(() => setJustAddedAppId(null), 2800);
        });
      }
    } catch (e) {
      if (preopenedWindow && !preopenedWindow.closed) preopenedWindow.close();
      showError(`Téléchargement ${isDocx ? 'Word' : 'PDF'} : ${e.message || e}${getDownloadPermissionHint()}`);
    } finally {
      if (isDocx) setDocxExporting(false);
    }
  };

  const downloadBaseCvPdf = async () => {
    setBaseCvPdfLoading(true);
    const preopenedWindow = prepareAppleDownloadWindow();
    const opts = templateOptions;
    let base = null;
    try {
      base = await apiGet('/api/cv');
    } catch (_) { /* fallback below */ }
    if (!base) base = lastBaseCv;
    if (base) setLastBaseCv(base);
    if (!base) {
      setBaseCvPdfLoading(false);
      if (preopenedWindow && !preopenedWindow.closed) preopenedWindow.close();
      showError('Impossible de charger ton CV de base. Vérifie ta connexion ou enregistre ton profil, puis réessaie.');
      return;
    }
    try {
      const pdfTemplateOptions = { ...opts, show_mots_cles_ats: opts?.show_mots_cles_ats === true };
      const { blob, filename } = await postPdfBlob({
        cv: base,
        template_id: templateId,
        template_options: pdfTemplateOptions,
      });
      await saveBlobWithPreferredMethod(blob, filename || 'CV-base.pdf', { preopenedWindow });
      trackEvent('base_cv_pdf_downloaded', { template_id: templateId, source: 'cv_tab' });
    } catch (e) {
      if (preopenedWindow && !preopenedWindow.closed) preopenedWindow.close();
      showError(`Téléchargement PDF : ${e.message || e}${getDownloadPermissionHint()}`);
    } finally {
      setBaseCvPdfLoading(false);
    }
  };

  const doDownloadPdf = async (templateOptsOverride, format = 'pdf') => {
    if (!lastAdaptedCv) return;
    const h = exportHintsRef.current;
    const hintsOk = !!(h && lastAdaptationId && h.adaptation_id === lastAdaptationId);
    const mergedPoste = (posteNom || '').trim() || (hintsOk ? (h.poste || '').trim() : '');
    const mergedEnt = (entrepriseNom || '').trim() || (hintsOk ? (h.entreprise || '').trim() : '');
    const conf = hintsOk && typeof h.entreprise_confidence === 'number' ? h.entreprise_confidence : 0;
    const needEntrepriseModal = !entrepriseFieldTouchedRef.current
      && (mergedEnt === '' || conf < EXPORT_ENTREPRISE_CONFIDENCE_OK);
    if (needEntrepriseModal) {
      pdfEntrepriseModalPendingOptsRef.current = templateOptsOverride;
      pdfEntrepriseModalMergedPosteRef.current = mergedPoste;
      pdfEntrepriseModalFormatRef.current = format;
      setPdfEntrepriseModalValue(mergedEnt);
      setPdfEntrepriseModalOpen(true);
      return;
    }
    await executePdfDownload(templateOptsOverride, mergedPoste, mergedEnt, format);
  };

  const closePdfEntrepriseModal = () => {
    setPdfEntrepriseModalOpen(false);
    pdfEntrepriseModalPendingOptsRef.current = null;
  };

  const confirmPdfEntrepriseModal = async () => {
    const v = pdfEntrepriseModalValue.trim();
    setEntrepriseNom(v);
    entrepriseFieldTouchedRef.current = true;
    setPdfEntrepriseModalOpen(false);
    const opts = pdfEntrepriseModalPendingOptsRef.current;
    pdfEntrepriseModalPendingOptsRef.current = null;
    const posteEff = pdfEntrepriseModalMergedPosteRef.current;
    await executePdfDownload(opts, posteEff, v, pdfEntrepriseModalFormatRef.current);
  };

  const runExportDossier = async (templateOptsOverride) => {
    if (!lastAdaptedCv) return;
    const h = exportHintsRef.current;
    const hintsOk = !!(h && lastAdaptationId && h.adaptation_id === lastAdaptationId);
    const posteEff = (posteNom || '').trim() || (hintsOk ? (h.poste || '').trim() : '');
    const entEff = (entrepriseNom || '').trim() || (hintsOk ? (h.entreprise || '').trim() : '');
    if (!posteEff) {
      showError("Indiquez l'intitulé du poste.");
      return;
    }
    if (!(posteNom || '').trim() && posteEff) setPosteNom(posteEff);
    if (!(entrepriseNom || '').trim() && entEff) setEntrepriseNom(entEff);
    const params = { template_id: templateId, template_options: templateOptsOverride ?? templateOptions };
    hideError();
    setExporting(true);

    const updateAppMeta = async () => {
      if (lastAdaptationId) {
        try {
          await apiPatch(`/api/applications/${encodeURIComponent(lastAdaptationId)}`, {
            poste: posteEff,
            entreprise: entEff,
          });
          loadApplications();
        } catch {
          /* patch application meta: non-bloquant */
        }
      }
    };

    // Sans sélecteur de dossier (Firefox, Safari) : on télécharge le ZIP tel quel.
    const pickerAvailable = typeof showDirectoryPicker === 'function';
    const preopenedWindow = pickerAvailable ? null : prepareAppleDownloadWindow();
    try {
      const folderName = getExportFolderName(entEff, posteEff);
      const rootHandle = pickerAvailable ? await showDirectoryPicker() : null;
      const { blob } = await apiPostBlob('/api/export-dossier-zip', {
        cv: lastAdaptedCv,
        titre: posteEff,
        entreprise: entEff,
        description: annonce,
        adaptation_id: lastAdaptationId || undefined,
        selection_a4: lastSelectionA4 || undefined,
        ...params,
      });
      if (rootHandle) {
        const subDir = await rootHandle.getDirectoryHandle(folderName, { create: true });
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(blob);
        const entries = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
        const filesWritten = [];
        for (const path of entries) {
          const name = path.includes('/') ? path.slice(path.indexOf('/') + 1) : path;
          const fileBlob = await zip.files[path].async('blob');
          const f = await subDir.getFileHandle(name, { create: true });
          const w = await f.createWritable();
          await w.write(fileBlob);
          await w.close();
          filesWritten.push(name);
        }
        setRapport({
          score_global: null,
          folder: rootHandle.name + '/' + folderName,
          files: filesWritten,
        });
        await updateAppMeta();
      } else {
        const zipName = `${folderName}.zip`;
        await saveBlobWithPreferredMethod(blob, zipName, { preopenedWindow });
        setRapport({ ...rapport, folder: zipName, files: [zipName] });
        await updateAppMeta();
      }
    } catch (e) {
      if (preopenedWindow && !preopenedWindow.closed) preopenedWindow.close();
      if (e.name === 'AbortError') {
        hideError();
      } else {
        showError('Export dossier : ' + (e.message || e));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleTemplateOptionsModalAfterClose = () => {
    const pending = preExportPendingActionRef.current;
    if (!pending) return;
    preExportPendingActionRef.current = null;
    try {
      localStorage.setItem(STORAGE_PRE_EXPORT_TEMPLATE_OPTIONS_DONE, '1');
    } catch (_) { /* ignore */ }
    const opts = templateOptions;
    if (pending === 'pdf' || pending === 'docx') {
      if (shouldShowExportAtsBlockModal()) {
        setExportAtsBlockModalShowMotsCles(opts?.show_mots_cles_ats === true);
        setExportAtsBlockReminderMode('every');
        setExportAtsBlockPendingAction(pending);
        setExportAtsBlockModalOpen(true);
      } else {
        const count = parseInt(localStorage.getItem('pdf_export_count') || '0', 10);
        if (count < 3) {
          setPendingPdfAction(pending);
          setAtsDisclaimerVisible(true);
        } else {
          doDownloadPdf(undefined, pending);
        }
      }
    } else if (pending === 'dossier') {
      if (shouldShowExportAtsBlockModal()) {
        setExportAtsBlockModalShowMotsCles(opts?.show_mots_cles_ats === true);
        setExportAtsBlockReminderMode('every');
        setExportAtsBlockPendingAction('dossier');
        setExportAtsBlockModalOpen(true);
      } else {
        void runExportDossier();
      }
    }
  };

  const closeExportAtsBlockModal = () => {
    setExportAtsBlockModalOpen(false);
    setExportAtsBlockPendingAction(null);
  };

  const confirmExportAtsBlockModal = () => {
    const nextOpts = { ...templateOptions, show_mots_cles_ats: exportAtsBlockModalShowMotsCles };
    setTemplateOptions(nextOpts);
    if (exportAtsBlockReminderMode === 'snooze7') {
      localStorage.setItem(STORAGE_EXPORT_ATS_BLOCK_SNOOZE, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } else {
      localStorage.removeItem(STORAGE_EXPORT_ATS_BLOCK_SNOOZE);
    }
    setExportAtsBlockModalOpen(false);
    const action = exportAtsBlockPendingAction;
    setExportAtsBlockPendingAction(null);
    if (action === 'pdf' || action === 'docx') {
      const count = parseInt(localStorage.getItem('pdf_export_count') || '0', 10);
      if (count < 3) {
        pendingExportTemplateOptionsRef.current = nextOpts;
        setPendingPdfAction(action);
        setAtsDisclaimerVisible(true);
      } else {
        doDownloadPdf(nextOpts, action);
      }
    } else if (action === 'dossier') {
      runExportDossier(nextOpts);
    }
  };

  /** Parcours d'export du CV adapté, commun au PDF et au Word (format : 'pdf' | 'docx'). */
  const handlePdf = (format = 'pdf') => {
    if (!lastAdaptedCv) return;
    if (preExportPendingActionRef.current) return;
    if (shouldShowPreExportTemplateOptions()) {
      preExportPendingActionRef.current = format;
      setExportPrepTemplateOptionsNonce((n) => n + 1);
      return;
    }
    if (shouldShowExportAtsBlockModal()) {
      setExportAtsBlockModalShowMotsCles(templateOptions?.show_mots_cles_ats === true);
      setExportAtsBlockReminderMode('every');
      setExportAtsBlockPendingAction(format);
      setExportAtsBlockModalOpen(true);
      return;
    }
    const count = parseInt(localStorage.getItem('pdf_export_count') || '0', 10);
    if (count < 3) {
      setPendingPdfAction(format);
      setAtsDisclaimerVisible(true);
    } else {
      doDownloadPdf(undefined, format);
    }
  };

  // Quand on switch sur "original", afficher le HTML de base dans l'iframe
  useEffect(() => {
    if (!isCvView || previewVariant !== 'original') return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    if (originalPreviewHtml) {
      iframe.srcdoc = originalPreviewHtml;
      return;
    }
    if (lastBaseCv) {
      postRenderHtml({
        cv: lastBaseCv,
        template_id: templateId,
        template_options: templateOptions,
        guide: true,
      })
        .then((html) => {
          setOriginalPreviewHtml(html);
          if (iframeRef.current) iframeRef.current.srcdoc = html;
        })
        .catch(() => {
        /* ignore */
      });
    }
  }, [previewVariant, isCvView, originalPreviewHtml, lastBaseCv, templateId, templateOptions, templateKey]);

  // Quand on switch sur "modified", afficher le HTML modifié dans l'iframe
  useEffect(() => {
    if (!isCvView || previewVariant !== 'modified') return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    if (tourHighlightStepActive && tourDemoPreviewHtml) {
      iframe.srcdoc = tourDemoPreviewHtml;
      return;
    }
    if (modifiedPreviewHtml) {
      iframe.srcdoc = modifiedPreviewHtml;
      return;
    }
    if (!lastAdaptedCv && previewHtmlFallback) {
      iframe.srcdoc = previewHtmlFallback;
    }
  }, [previewVariant, isCvView, modifiedPreviewHtml, tourDemoPreviewHtml, tourHighlightStepActive, previewHtmlFallback, lastAdaptedCv, templateKey]);

  const handleExportDossier = async () => {
    if (!lastAdaptedCv) return;
    const h = exportHintsRef.current;
    const hintsOk = !!(h && lastAdaptationId && h.adaptation_id === lastAdaptationId);
    const mergedPoste = (posteNom || '').trim() || (hintsOk ? (h.poste || '').trim() : '');
    if (!mergedPoste) {
      showError("Indiquez l'intitulé du poste.");
      return;
    }
    if (preExportPendingActionRef.current) return;
    if (shouldShowPreExportTemplateOptions()) {
      preExportPendingActionRef.current = 'dossier';
      setExportPrepTemplateOptionsNonce((n) => n + 1);
      return;
    }
    if (shouldShowExportAtsBlockModal()) {
      setExportAtsBlockModalShowMotsCles(templateOptions?.show_mots_cles_ats === true);
      setExportAtsBlockReminderMode('every');
      setExportAtsBlockPendingAction('dossier');
      setExportAtsBlockModalOpen(true);
      return;
    }
    await runExportDossier();
  };

  const handleStatutChange = async (id, statut, extra = {}) => {
    try {
      await apiPatch(`/api/applications/${encodeURIComponent(id)}`, { statut, ...extra });
      setCandidaturesError('');
      const poste = applications.find((a) => a.id === id)?.poste;
      setStatutAnnounce(`${poste ? `${poste} : s` : 'S'}tatut changé en « ${STATUT_LABELS[statut] || statut} ».`);
      loadApplications();
    } catch (e) {
      setCandidaturesError(e?.message || 'Impossible de mettre à jour le statut.');
    }
  };

  const handleStatutSelect = (app, newStatut) => {
    if (newStatut === 'refus') {
      setStatutModalType('refus');
      setStatutModalAppId(app.id);
      setStatutModalApp(app);
      setRefusRaisonType(app.refus_raison_type || '');
      setRefusRaison(app.refus_raison || '');
      return;
    }
    if (newStatut === 'interview') {
      setStatutModalType('interview');
      setStatutModalAppId(app.id);
      setStatutModalApp(app);
      setInterviewDraft(EMPTY_INTERVIEW);
      return;
    }
    handleStatutChange(app.id, newStatut);
  };

  const submitRefusModal = async (skipFeedback) => {
    if (!statutModalAppId) return;
    setStatutModalSubmitting(true);
    try {
      await apiPatch(`/api/applications/${encodeURIComponent(statutModalAppId)}`, {
        statut: 'refus',
        ...(skipFeedback ? {} : { refus_raison_type: refusRaisonType.trim() || undefined, refus_raison: refusRaison || undefined }),
      });
      loadApplications();
      setStatutModalType(null);
      setStatutModalAppId(null);
      setStatutModalApp(null);
      setCandidaturesError('');
    } catch (e) {
      setCandidaturesError(e.message || 'Erreur enregistrement');
    } finally {
      setStatutModalSubmitting(false);
    }
  };

  /** Passage en Entretien : ajoute l'entretien saisi à la liste ; « Passer » change seulement le statut. */
  const submitInterviewModal = async (skipInterview) => {
    if (!statutModalAppId) return;
    setStatutModalSubmitting(true);
    try {
      await apiPatch(`/api/applications/${encodeURIComponent(statutModalAppId)}`, {
        statut: 'interview',
        ...(skipInterview ? {} : { interviews: [...(statutModalApp?.interviews || []), interviewDraft] }),
      });
      loadApplications();
      setStatutModalType(null);
      setStatutModalAppId(null);
      setStatutModalApp(null);
      setCandidaturesError('');
    } catch (e) {
      setCandidaturesError(e.message || 'Erreur enregistrement');
    } finally {
      setStatutModalSubmitting(false);
    }
  };

  const handleKanbanDrop = (targetStatut, app) => {
    setKanbanDraggedId(null);
    setKanbanDragOverColumn(null);
    // « À postuler » est dans la colonne Candidatures : la lâcher sur sa propre colonne ne l'envoie pas.
    if (targetStatut === 'candidature_envoyee' && app.statut === 'a_postuler') return;
    if (targetStatut === 'refus') {
      handleStatutSelect(app, 'refus');
      return;
    }
    if (targetStatut === 'interview') {
      handleStatutSelect(app, 'interview');
      return;
    }
    handleStatutChange(app.id, targetStatut);
  };

  /** Offre collée gardée pour plus tard : carte « À postuler » sans adaptation (AXE-1319). */
  const handleSaveOfferForLater = async (text) => {
    hideError();
    try {
      await apiPost('/api/applications/save-for-later', { description: text }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS });
      loadApplications();
      setChatMessages((prev) => [...prev, {
        role: 'assistant',
        content: 'Offre gardée dans Mes candidatures, avec le badge « À postuler ». Tu pourras adapter ton CV depuis sa carte.',
      }]);
      return true;
    } catch (e) {
      showError(e?.message || 'Impossible de garder cette offre.');
      return false;
    }
  };

  /** « Adapter mon CV » depuis une carte « À postuler » : même texte d'offre = même carte, qui passe en envoyée. */
  const adaptSavedOffer = async (app) => {
    try {
      const full = await apiGet(`/api/applications/${encodeURIComponent(app.id)}`);
      navigate('/app/cv');
      resetAdaptationWorkspace();
      setPosteNom(full?.poste || '');
      setEntrepriseNom(full?.entreprise || '');
      setSourceOffreValue(full?.source_offre || '');
      cvChatComposerRef.current?.setValue((full?.description_full || '').trim());
    } catch (e) {
      setCandidaturesError(e?.message || 'Impossible d’ouvrir cette offre.');
    }
  };

  const handleArchive = async (id, isArchived) => {
    try {
      await apiPatch(`/api/applications/${encodeURIComponent(id)}`, { archived: isArchived });
      loadApplications();
    } catch {
      /* ignore */
    }
  };

  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [firstOfferNudgeOpen, setFirstOfferNudgeOpen] = useState(false);
  const [manageSubscriptionModalOpen, setManageSubscriptionModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelReasonText, setCancelReasonText] = useState('');

  const handleSignOut = async () => {
    setSignOutConfirmOpen(false);
    if (supabase) await supabase.auth.signOut();
  };

  // CGU (AXE-1636) : version en vigueur et accord du compte, lus à chaque ouverture de session.
  const [cguStatus, setCguStatus] = useState(null);
  useEffect(() => {
    setCguStatus(null);
    if (!sessionUserId) return undefined;
    let cancelled = false;
    apiGet('/api/account/cgu')
      .then((data) => {
        if (!cancelled) setCguStatus(data || null);
      })
      .catch(() => {
        /* API indisponible : on ne bloque pas l'app, l'écran reviendra à la prochaine connexion */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionUserId]);

  /** Prod : sur téléphone, seuls les écrans de MOBILE_READY_APP_ROUTES sont ouverts (AXE-1306). Opt-out : VITE_ALLOW_MOBILE_APP=true */
  const mobileAppGateActive =
    import.meta.env.PROD &&
    import.meta.env.VITE_ALLOW_MOBILE_APP !== 'true' &&
    import.meta.env.VITE_ALLOW_MOBILE_APP !== '1';
  const mobileViewportTooNarrow = useIsMobileViewport();
  // Adaptation lancée depuis le plan (dernier message, hors avis d'arrêt) : le plan suit déjà les étapes, pas de second bloc.
  const planRunInChat = adapting && chatMessages.findLast((m) => m.kind !== 'adapt_stopped')?.kind === 'todo_plan';
  // Plus d'arrêt une fois sur « Finalisation » : la sauvegarde (qui compte l'adaptation) peut déjà être en cours.
  const adaptStopAction = adaptStepIndex < adaptStepLabels.length - 1 ? (
    <div className="cv-chat-todo-actions">
      <Button type="button" variant="secondary" size="sm" onClick={() => adaptRunAbortRef.current?.abort()}>
        Arrêter
      </Button>
    </div>
  ) : null;

  // Téléphone (AXE-1303) : la feuille A4 de l'aperçu est mise à l'échelle de l'écran (--cv-preview-scale) ;
  // on lit le détail en pinçant (zoom natif du navigateur).
  // Sans tableau de dépendances : l'aperçu est monté tard (session, profil), on suit l'élément quand il apparaît.
  const previewScaleObserverRef = useRef(null);
  useEffect(() => {
    const wrap = mobileViewportTooNarrow ? previewWrapRef.current : null;
    const current = previewScaleObserverRef.current;
    if (current?.wrap === wrap) return;
    if (current) {
      current.observer.disconnect();
      current.wrap.style.removeProperty('--cv-preview-scale');
      previewScaleObserverRef.current = null;
    }
    if (!wrap) return;
    const A4_WIDTH_PX = 794;
    const sync = () => {
      const st = getComputedStyle(wrap);
      const inner = wrap.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
      const next = inner > 0 ? String(Math.min(1, inner / A4_WIDTH_PX)) : '';
      if (next && wrap.style.getPropertyValue('--cv-preview-scale') !== next) wrap.style.setProperty('--cv-preview-scale', next);
    };
    // rAF : changer l'échelle change la hauteur de l'élément observé (sinon « ResizeObserver loop »).
    const observer = new ResizeObserver(() => requestAnimationFrame(sync));
    observer.observe(wrap);
    previewScaleObserverRef.current = { wrap, observer };
  });
  useEffect(() => () => previewScaleObserverRef.current?.observer.disconnect(), []);

  const showMobileAppGate =
    mobileAppGateActive &&
    mobileViewportTooNarrow &&
    pathname.startsWith('/app') &&
    !isMobileReadyAppPathname(pathname);

  useEffect(() => {
    if (!showMobileAppGate) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showMobileAppGate]);

  const showProfileCvLoadError =
    !!session && pathname.startsWith('/app') && onboardingChecked && !!profileCvLoadError;

  useEffect(() => {
    if (!showProfileCvLoadError) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showProfileCvLoadError]);

  const handleProfileSaveSuccess = () => {
    apiGet('/api/cv')
      .then((cv) => {
        if (cv) {
          setLastBaseCv(cv);
          setFreshPreviewPhotoUrl(cv.photo_url ?? null);
        }
      })
      .catch(() => {
        /* ignore */
      })
      .finally(() => {
        if (!lastAdaptedCv && adaptTodoPlan?.outputLanguage !== 'offer') {
          loadInitialPreview();
        }
      });
  };

  useEffect(() => {
    const trimmed = applicationSearchQuery.trim();
    if (trimmed === '') {
      setApplicationSearchDebounced('');
      return;
    }
    const t = setTimeout(() => setApplicationSearchDebounced(trimmed), 200);
    return () => clearTimeout(t);
  }, [applicationSearchQuery]);

  useEffect(() => {
    if (!candidaturesAddMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (candidaturesAddMenuRef.current && !candidaturesAddMenuRef.current.contains(e.target)) {
        setCandidaturesAddMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCandidaturesAddMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [candidaturesAddMenuOpen]);

  const filteredApplications = useMemo(() => {
    const q = applicationSearchDebounced.toLowerCase();
    let list = applications;
    if (q) {
      list = list.filter((app) => {
        const poste = ((app.poste || app.poste_offre || '') + ' ').toLowerCase();
        const entreprise = ((app.entreprise || '') + ' ').toLowerCase();
        const source = ((app.source_offre || '') + ' ').toLowerCase();
        const date = ((app.date || '') + ' ').toLowerCase();
        return poste.includes(q) || entreprise.includes(q) || source.includes(q) || date.includes(q);
      });
    }
    if (candidaturesMetricFilter === 'relancer') {
      list = list.filter((app) => isApplicationToFollowUp(app));
    }
    return list;
  }, [applications, applicationSearchDebounced, candidaturesMetricFilter]);

  const filteredNonArchivedCount = useMemo(
    () => filteredApplications.filter((a) => !a.archived).length,
    [filteredApplications],
  );
  const filteredArchived = useMemo(
    () => filteredApplications.filter((a) => a.archived),
    [filteredApplications],
  );

  const applicationStats = useMemo(() => computeApplicationMetrics(applications), [applications]);
  const goalProgress = useMemo(
    () => (applicationGoal ? countSentInGoalPeriod(allApplications, applicationGoal.period) : 0),
    [allApplications, applicationGoal],
  );

  /* Mode full Supabase : sans config Supabase, on n'affiche que l'écran de configuration */
  if (!supabase) {
    return (
      <div className="login-screen">
        <div className="login-screen-card">
          <img src="/favicon.svg" alt="AxeL Job" className="login-screen-logo" />
          <h1>AxeL Job</h1>
          <p className="login-screen-intro">
            {supabaseConfigMessage(import.meta.env.DEV)}
          </p>
        </div>
      </div>
    );
  }

  /* Réinitialisation mot de passe : utilisateur arrivé via le lien email, doit définir un nouveau mot de passe */
  if (session && recoveryMode) {
    return <RecoveryPasswordForm onDone={() => setRecoveryMode(false)} />;
  }

  /* MFA optionnel : si l'utilisateur a activé la MFA, demander le code TOTP avant d'accéder à l'app */
  if (session && mfaChallengeRequired) {
    return (
      <MfaChallengeScreen
        onSuccess={() => {
          setMfaChallengeRequired(false);
          supabase?.auth?.getSession().then(({ data: { session: s } }) => {
            setSession(s);
            setAuthToken(s?.access_token ?? null);
          });
        }}
      />
    );
  }

  /* Non connecté : login visible tout de suite (AXE-372), sans attendre getSession. */
  /* AXE-504 : session ouverte mais simple visite de / ou /login -> on affiche la page publique */
  const publicStay = !!session && decidePublicEntry({
    hasSession: true,
    pathname,
    locationState: location.state,
    authCallback: hasPendingAuthCallback() || sawNoSessionRef.current,
  }) === 'stay';
  if (!session || publicStay) {
    const authMode = authModeFromPath(pathname);
    if (authMode) {
      const authTitle = authMode === 'signup' ? 'Créer un compte' : authMode === 'reset' ? 'Mot de passe oublié' : 'Connexion';
      return (
        <div className="login-screen login-screen--split" data-section="login">
          <button type="button" className="login-screen-back" onClick={() => navigate('/')} aria-label="Retour à l'accueil" {...analyticsAttrs('nav-link-back', 'header', 'tertiary', 'nav')}>
            &larr; Retour à l&apos;accueil
          </button>
          <AuthLayout>
            <div className="login-screen-card auth-layout-card">
              <img src="/favicon.svg" alt="AxeL Job" className="login-screen-logo" />
              <h1>{authTitle}</h1>
              <p className="login-screen-intro">Adapte ton CV à chaque offre en quelques secondes.</p>
              {loginOtpExpired && (
                <div className="auth-error" style={{ marginBottom: '1rem' }}>
                  Le lien de connexion a expiré ou n&apos;est plus valide. Demande un nouveau lien ci-dessous.
                </div>
              )}
              <AuthForm onSuccess={() => setAuthLoading(false)} />
            </div>
          </AuthLayout>
        </div>
      );
    }
    if (pathname === '/') {
      return <Suspense fallback={<div className="landing" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span aria-hidden>Chargement…</span></div>}><LandingPage onCtaClick={() => navigate('/login', loginNavOptions())} onSignupClick={() => navigate('/inscription?plan=free', loginNavOptions())} onProClick={() => navigate('/inscription?plan=pro', loginNavOptions())} /></Suspense>;
    }
    const marketing = renderPublicMarketingPage(pathname, navigate);
    if (marketing) return marketing;
    if (authLoading || pathname.startsWith('/app')) {
      return (
        <div className="landing" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span aria-live="polite">Chargement…</span>
        </div>
      );
    }
    return <Suspense fallback={null}><NotFoundPage /></Suspense>;
  }

  /* Connecté : redirection / ou /login vers /app (useEffect) ; pages publiques hors /app ; sinon 404 */
  if (!authLoading && session && isPublicEntryPath(pathname)) {
    return (
      <div className="app-shell" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span aria-live="polite">Chargement…</span>
      </div>
    );
  }
  if (!authLoading && session && !pathname.startsWith('/app')) {
    const marketing = renderPublicMarketingPage(pathname, navigate);
    if (marketing) return marketing;
    return <Suspense fallback={null}><NotFoundPage /></Suspense>;
  }

  const showOnboardingBoot = !!(session && pathname.startsWith('/app') && !onboardingChecked);

  return (
    <Suspense fallback={<div className="app-shell" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span aria-hidden>Chargement…</span></div>}>
    <div className={`app-shell${mobileViewportTooNarrow ? ' app-shell--tabbar' : ''}`}>
      {showMobileAppGate && (
        <div className="app-mobile-gate" role="dialog" aria-modal="true" aria-labelledby="app-mobile-gate-title">
          <div className="app-mobile-gate-card">
            <img src="/favicon.svg" alt="" className="app-mobile-gate-logo" width={48} height={48} />
            <h1 id="app-mobile-gate-title">Cet écran n’est pas encore disponible sur téléphone</h1>
            <p className="app-mobile-gate-lead">
              Il fonctionne sur ordinateur. Tu peux revenir à l’écran précédent ou suivre tes candidatures.
            </p>
            <div className="app-mobile-gate-actions">
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  // Pas d'historique (lien ouvert directement) : Mes candidatures, ouvert sur téléphone.
                  if (location.key !== 'default') navigate(-1);
                  else navigate(APP_ROUTES.candidatures, { replace: true });
                }}
              >
                Revenir
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  if (supabase) await supabase.auth.signOut();
                }}
              >
                Se déconnecter
              </Button>
            </div>
          </div>
        </div>
      )}
      {shouldShowCguGate(cguStatus, pathname) && (
        <CguUpdateGate
          status={cguStatus}
          onAccepted={() => setCguStatus({ ...cguStatus, accepted: true })}
          onOpenAccount={() => navigate(APP_ROUTES.compteParametres)}
          onSignOut={handleSignOut}
        />
      )}
      {showProfileCvLoadError && (
        <div className="app-mobile-gate" role="alertdialog" aria-modal="true" aria-labelledby="profile-load-err-title">
          <div className="app-mobile-gate-card">
            <h1 id="profile-load-err-title">Profil inaccessible</h1>
            <p className="app-mobile-gate-lead">{profileCvLoadError}</p>
            <div className="app-mobile-gate-actions">
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  clearApiOutageCooldown();
                  setProfileRefreshKey((k) => k + 1);
                }}
              >
                Réessayer
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  if (supabase) await supabase.auth.signOut();
                }}
              >
                Se déconnecter
              </Button>
            </div>
          </div>
        </div>
      )}
      {showOnboardingBoot && (
        <div className="app-onboarding-boot" role="status" aria-live="polite" aria-busy="true">
          <span className="app-onboarding-boot-spinner" aria-hidden />
          <span>Chargement…</span>
        </div>
      )}
      <AppTopbar
        session={session}
        usage={usage}
        checkoutLoading={checkoutLoading}
        onUpgradeClick={handleUpgradeClick}
        onProBadgeClick={() => setProModalVisible(true)}
        onCookieSettingsClick={() => {
          if (typeof window.axelOpenCookieSettings === 'function') window.axelOpenCookieSettings();
        }}
        onSignOutClick={() => setSignOutConfirmOpen(true)}
      />

      <main className="app-main" id="main-content">
        {needsOnboarding && onboardingChecked && view === 'bienvenue' && (
          <OnboardingWizard
            session={session}
            templatesList={templatesList}
            onImportedTemplate={handleUserPickTemplate}
            onComplete={(target) => {
              const dest = target === 'profil' ? '/app/profil' : '/app/cv';
              welcomeExitRef.current = dest;
              setNeedsOnboarding(false);
              setOnboardingChecked(true);
              setProfileRefreshKey((k) => k + 1);
              if (target !== 'profil' && session?.user?.id) {
                try {
                  localStorage.removeItem(`cv_bot_tour_done_main_phase1_${session.user.id}`);
                } catch (_) { /* ignore */ }
              }
              navigate(dest);
            }}
          />
        )}
        <div id="viewCv" className={`view-panel app-page cv-chat-page ${isCvView ? 'active' : ''}`} style={{ display: isCvView ? 'flex' : 'none' }}>
          <PageHeader
            title="Adapter mon CV"
            titleExtra={(
              <button type="button" className="page-tour-help" onClick={handleRestartTour} title="Revoir le tutoriel" aria-label="Revoir le tutoriel">
                ?
              </button>
            )}
            subtitle="Colle une offre d'emploi : l'IA adapte ton CV à ce poste, puis tu l'exportes en PDF."
            actions={(
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="btn-new-adapt-session"
                  onClick={requestNewCandidatureWorkspace}
                  disabled={adapting}
                  title="Vider le chat et l’aperçu pour adapter ton CV à une autre offre (sans supprimer tes candidatures enregistrées)"
                  {...analyticsAttrs('cv-header-cta-new', 'header', 'secondary', 'cta')}
                >
                  Recommencer
                </Button>
            )}
          />
          <ConfirmDialog
            open={confirmRestartOpen}
            title="Recommencer avec une autre offre ?"
            message="Le chat et l'aperçu de cette session seront effacés. Ta candidature reste dans « Mes candidatures » si elle a déjà été enregistrée."
            confirmLabel="Recommencer"
            confirmVariant="danger"
            onCancel={closeConfirmRestart}
            onConfirm={startNewCandidatureWorkspace}
          />
          {usage && usage.plan === 'free' && usage.adaptations_used >= 2 && (
            <div className="free-plan-banner">
              <span>{(() => {
                const rem = usage.adaptations_quota_remaining ?? (usage.adaptations_limit - usage.adaptations_used);
                return rem <= 0 ? 'Tes adaptations gratuites sont épuisées.' : `Il te reste ${rem} adaptation${rem > 1 ? 's' : ''} gratuite${rem > 1 ? 's' : ''}.`;
              })()}</span>
              <Button type="button" variant="primary" size="sm" onClick={handleUpgradeClick} disabled={checkoutLoading} loading={checkoutLoading} {...analyticsAttrs('cv-banner-cta-upgrade', 'banner', 'primary', 'cta')}>
                {checkoutLoading ? '…' : 'Passer Pro - 10€/mois'}
              </Button>
            </div>
          )}
          {usage && usage.adaptations_used === 0 && (
            <div className="zero-adapt-banner" role="status">
              <span>
                Prochaine étape : colle une offre dans le champ ci-dessous et envoie (Entrée). C’est ce qui déclenche l’adaptation et crée ta candidature.
              </span>
            </div>
          )}
          <div className={`cv-chat-layout${mobileViewportTooNarrow && ((mobilePreviewOpen && lastAdaptedCv) || tourPreviewStep || location.state?.supportHighlight?.preview) ? ' cv-chat-layout--preview-open' : ''}`} data-analytics-section="cv_workspace">
            <div className="cv-chat-area" data-analytics-section="chat">
              <div className="cv-chat-messages" role="log">
                {chatMessages.length === 0 && (
                  <div className="cv-chat-placeholder">
                    {annonce.trim() ? (
                      <p>Demande à l&apos;IA d&apos;ajuster ton CV (ex. « Mets plus en valeur mon expérience en React »).</p>
                    ) : (
                      <>
                        <p className="cv-chat-placeholder-title">Adapte ton CV à une offre en 3 étapes</p>
                        <ol className="cv-chat-steps">
                          <li><strong>Colle l&apos;annonce</strong> (texte ou lien) dans le champ en bas, puis envoie.</li>
                          <li><strong>L&apos;IA adapte ton CV</strong> à partir de ton profil. {mobileViewportTooNarrow ? 'Ton CV s’ouvre ensuite depuis le chat.' : 'L’aperçu s’affiche à côté.'}</li>
                          <li><strong>Affine par message</strong> si besoin, puis télécharge le PDF.</li>
                        </ol>
                        {(() => {
                          // Offre gardée « À postuler » la plus récente : on la reprend (même action que sa carte).
                          const saved = allApplications
                            .filter((a) => !a.archived && a.statut === 'a_postuler')
                            .sort((a, b) => String(b.created_at || b.date || '').localeCompare(String(a.created_at || a.date || '')))[0];
                          if (saved) {
                            return (
                              <div className="cv-chat-starters">
                                <p className="cv-chat-starters-title">Reprendre une offre gardée</p>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="cv-chat-starter"
                                  onClick={() => adaptSavedOffer(saved)}
                                  {...analyticsAttrs('cv-empty-cta-resume-saved', 'empty', 'secondary', 'cta')}
                                >
                                  {[saved.poste || saved.poste_offre || 'Sans intitulé', saved.entreprise].filter(Boolean).join(' - ')}
                                </Button>
                              </div>
                            );
                          }
                          return (
                            <div className="cv-chat-starters">
                              <p className="cv-chat-starters-title">Pas d’annonce sous la main ? Essaie avec un exemple :</p>
                              {EXEMPLES_ANNONCES.map((ex) => (
                                <Button
                                  key={ex.label}
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="cv-chat-starter"
                                  onClick={() => {
                                    cvChatComposerRef.current?.setValue(ex.text);
                                    cvChatComposerRef.current?.focus();
                                  }}
                                  {...analyticsAttrs('cv-empty-cta-example', 'empty', 'secondary', 'cta')}
                                >
                                  {ex.label}
                                </Button>
                              ))}
                            </div>
                          );
                        })()}
                      </>
                    )}
                    {usage && usage.plan === 'free' && (
                      <p className="usage-hint">{usage.adaptations_used} / {usage.adaptations_limit} adaptations gratuites</p>
                    )}
                  </div>
                )}
                {chatMessages.map((m, i) => (
                  <div key={i} className={`cv-chat-msg cv-chat-msg--${m.role}${m.kind === 'todo_plan' ? ' cv-chat-msg--plan' : ''}`}>
                    <div className={`cv-chat-msg-content${m.role === 'user' && typeof m.content === 'string' && m.content.length > 280 ? ' cv-chat-msg-content--user-collapsible' : ''}`}>
                      {m.kind === 'todo_plan' && adaptTodoPlan ? (
                        <div className="cv-chat-todo-card">
                          <div className="cv-chat-todo-header">
                            <p className="cv-chat-todo-title">
                              {(adaptTodoPlan.assistantMessage || m.content || "Plan d'adaptation")}
                            </p>
                            <span className="cv-chat-todo-badge">
                              {(adaptTodoPlan.todo || []).length > 1 ? `${adaptTodoPlan.todo.length} étapes` : '1 étape'}
                            </span>
                          </div>
                          {Array.isArray(adaptTodoPlan.attachments) && adaptTodoPlan.attachments.length > 0 && (
                            <p className="cv-chat-todo-docs">Lu : {adaptTodoPlan.attachments.join(', ')}</p>
                          )}
                          <div className="cv-chat-todo-list">
                            {(adaptTodoPlan.todo || []).map((step) => {
                              const sid = String(step.id);
                              const inRun = adaptRunStepIds.length === 0 || adaptRunStepIds.includes(sid);
                              const progressState = !inRun
                                ? ''
                                : lastAdaptedCv && !planRunInChat
                                  ? 'cv-chat-todo-item--done'
                                  : adapting
                                    ? (adaptStreamDoneStepIds.includes(sid)
                                        ? 'cv-chat-todo-item--done'
                                        : adaptStreamRunningStepId === sid
                                          ? 'cv-chat-todo-item--running'
                                          : '')
                                    : '';
                              return (
                                <div key={step.id} className={`cv-chat-todo-item ${progressState}`}>
                                  <span className="cv-chat-todo-item-title">{step.title}</span>
                                  {!adapting && !lastAdaptedCv && (
                                    <button
                                      type="button"
                                      className="cv-chat-todo-item-remove"
                                      onClick={() => handleRemoveTodoStep(step.id)}
                                      title={`Retirer ${step.title}`}
                                      aria-label={`Retirer ${step.title}`}
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {!lastAdaptedCv && adaptTodoPlan.languageMismatch ? (() => {
                            const langCopy = adaptLanguagePreviewCopy(
                              adaptTodoPlan.cvLanguage,
                              adaptTodoPlan.offerLanguage,
                              adaptTodoPlan.outputLanguage,
                              languagePreviewStatus,
                              Boolean(adaptTodoPlan.languageRemembered),
                            );
                            if (!langCopy) return null;
                            return (
                              <div
                                className={`cv-chat-todo-lang${languagePreviewStatus === 'error' ? ' cv-chat-todo-lang--error' : ''}${languagePreviewStatus === 'loading' ? ' cv-chat-todo-lang--loading' : ''}`}
                                role="status"
                                aria-live="polite"
                                aria-busy={languagePreviewStatus === 'loading' || undefined}
                              >
                                <div className="cv-chat-todo-lang-head">
                                  {languagePreviewStatus === 'loading' ? (
                                    <span className="cv-lang-spinner" aria-hidden="true" />
                                  ) : null}
                                  <p className="cv-chat-todo-lang-title ds-label-sm">{langCopy.title}</p>
                                </div>
                                <p className="cv-chat-todo-lang-body ds-body-md">{langCopy.body}</p>
                                <div className="cv-chat-todo-lang-actions">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={openAdaptLanguageDialog}
                                    disabled={adapting}
                                  >
                                    {langCopy.changeLabel}
                                  </Button>
                                  {langCopy.forgetLabel ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={forgetStoredLanguageChoice}
                                      disabled={adapting}
                                    >
                                      {langCopy.forgetLabel}
                                    </Button>
                                  ) : null}
                                  {languagePreviewStatus === 'error' && langCopy.retryLabel ? (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => applyLanguagePreview(adaptTodoPlan.outputLanguage || 'offer')}
                                      disabled={adapting}
                                    >
                                      {langCopy.retryLabel}
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })() : null}
                          {!lastAdaptedCv && (
                            <div className="cv-chat-todo-actions">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={handleRunTodoPlan}
                                disabled={
                                  adapting
                                  || (
                                    !adaptTodoPlan.languageRemembered
                                    && (
                                      languagePreviewStatus === 'loading'
                                      || (
                                        Boolean(adaptTodoPlan.languageMismatch)
                                        && adaptTodoPlan.outputLanguage === 'offer'
                                        && languagePreviewStatus !== 'ready'
                                      )
                                    )
                                  )
                                }
                                {...analyticsAttrs('cv-todo-cta-run', 'todo', 'primary', 'cta')}
                              >
                                Valider et lancer
                              </Button>
                              <Button type="button" variant="secondary" size="sm" onClick={requestNewCandidatureWorkspace} disabled={adapting}>
                                Annuler
                              </Button>
                            </div>
                          )}
                          {planRunInChat ? (
                            <>
                              <p className="cv-chat-plan-progress" role="status" aria-busy="true">Adaptation en cours…</p>
                              {adaptStopAction}
                            </>
                          ) : null}
                          {adaptTodoLastAction ? <p className="cv-chat-todo-last-action">{adaptTodoLastAction}</p> : null}
                        </div>
                      ) : (
                        <>
                          {m.role === 'user' && typeof m.content === 'string' && m.content.length > 280 && !expandedUserMessages[i]
                            ? `${m.content.slice(0, 280)}…`
                            : m.content}
                          {m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length > 0 && (
                            <span className="cv-chat-msg-files">
                              {m.attachments.map((name) => {
                                const ext = String(name).split('.').pop()?.toLowerCase();
                                const isPhoto = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext);
                                const kind = ext === 'pdf' ? 'PDF' : ext === 'docx' ? 'DOCX' : isPhoto ? 'Photo' : 'Fichier';
                                return (
                                  <span key={name} className="cv-chat-msg-file" title={name}>
                                    {isPhoto ? <HiPhoto aria-hidden="true" /> : <HiDocumentText aria-hidden="true" />}
                                    <span className="cv-chat-msg-file-name">{name}</span>
                                    <span className="cv-chat-msg-file-kind">{kind}</span>
                                  </span>
                                );
                              })}
                            </span>
                          )}
                          {m.role === 'user' && typeof m.content === 'string' && m.content.length > 280 ? (
                            <button
                              type="button"
                              className={`cv-chat-msg-toggle ${expandedUserMessages[i] ? 'is-expanded' : 'is-collapsed'}`}
                              onClick={() => setExpandedUserMessages((prev) => ({ ...prev, [i]: !prev[i] }))}
                              aria-expanded={!!expandedUserMessages[i]}
                              title={expandedUserMessages[i] ? 'Réduire' : 'Afficher tout'}
                            >
                              {expandedUserMessages[i] ? <HiChevronUp aria-hidden="true" /> : <HiChevronDown aria-hidden="true" />}
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                    {m.role === 'assistant' && (() => {
                      const isResult = m.kind === 'result' && m.cv;
                      const isCurrent = isResult && m.cv === lastAdaptedCv;
                      const isLastResult = isResult && !chatMessages.slice(i + 1).some((n) => n.kind === 'result');
                      const isLastAssistant = !chatMessages.slice(i + 1).some((n) => n.role === 'assistant');
                      return (
                        <div className="cv-chat-msg-footer">
                          {isResult && isCurrent && mobileViewportTooNarrow && (
                            <button
                              type="button"
                              className="cv-chat-cv-file"
                              onClick={() => setMobilePreviewOpen(true)}
                              {...analyticsAttrs('cv-chat-cta-open-preview', 'chat', 'primary', 'cta')}
                            >
                              <span className="cv-chat-cv-file-icon" aria-hidden="true"><HiDocumentText /></span>
                              <span className="cv-chat-cv-file-text">
                                <span className="cv-chat-cv-file-name">{adaptedExportFilename(posteNom, entrepriseNom)}</span>
                                <span className="cv-chat-cv-file-hint">Voir, changer de modèle, télécharger</span>
                              </span>
                            </button>
                          )}
                          {isResult && (isLastResult || !isCurrent) && (
                            <div className="cv-chat-msg-actions">
                              {isLastResult && m.iteration && (
                                <Button type="button" variant="ghost" size="sm" onClick={() => regenerateIteration(m.iteration)} disabled={adapting} title="Refaire cette proposition">
                                  <HiArrowPath aria-hidden="true" />
                                  Relancer
                                </Button>
                              )}
                              {!isCurrent && (
                                <Button type="button" variant="ghost" size="sm" onClick={() => restoreCvVersion(m.cv)} disabled={adapting} title="Reprendre le CV de cette réponse">
                                  <HiArrowUturnLeft aria-hidden="true" />
                                  Revenir à cette version
                                </Button>
                              )}
                            </div>
                          )}
                          {isLastAssistant ? <p className="cv-chat-ai-note">AxelIA est une IA et peut faire des erreurs.</p> : null}
                        </div>
                      );
                    })()}
                  </div>
                ))}
                {adaptPlanLoading && !lastAdaptedCv && (
                  <div className="cv-chat-msg cv-chat-msg--assistant" aria-live="polite" aria-busy="true">
                    <div className="cv-chat-msg-content cv-chat-plan-loading">
                      <div className="cv-chat-plan-loading__shimmer" aria-hidden="true" />
                      <p className="cv-chat-plan-loading__title">Préparation de ton plan</p>
                      <p className="cv-chat-plan-loading__hint">Lecture de l’offre et repérage des points à adapter…</p>
                      <div className="cv-chat-plan-loading__dots" aria-hidden="true">
                        <span className="cv-chat-plan-loading__dot" />
                        <span className="cv-chat-plan-loading__dot" />
                        <span className="cv-chat-plan-loading__dot" />
                      </div>
                    </div>
                  </div>
                )}
                {adapting && !planRunInChat && (
                  <div className="cv-chat-msg cv-chat-msg--assistant cv-chat-msg--plan">
                    <div className="cv-chat-msg-content cv-adapt-steps-wrap">
                      {/* Même rendu que le plan (AXE-1303) : relances et affinages. */}
                      <div className="cv-chat-todo-card">
                        <div className="cv-chat-todo-header">
                          <p className="cv-chat-todo-title">Je retravaille ton CV.</p>
                          <span className="cv-chat-todo-badge">
                            {adaptStepLabels.length > 1 ? `${adaptStepLabels.length} étapes` : '1 étape'}
                          </span>
                        </div>
                        <div className="cv-chat-todo-list cv-adapt-steps" role="list" aria-label="Étapes d’adaptation">
                          {adaptStepLabels.map((label, i) => (
                            <div
                              key={i}
                              role="listitem"
                              className={`cv-chat-todo-item ${i < adaptStepIndex ? 'cv-chat-todo-item--done' : i === adaptStepIndex ? 'cv-chat-todo-item--running' : ''}`}
                            >
                              <span className="cv-chat-todo-item-title">{label}</span>
                            </div>
                          ))}
                        </div>
                        <p className="cv-chat-plan-progress" role="status" aria-busy="true">Adaptation en cours…</p>
                        {adaptStopAction}
                      </div>
                    </div>
                  </div>
                )}
                <div ref={chatMessagesEndRef} aria-hidden="true" style={{ height: 0 }} />
              </div>
              {error && <div className="error cv-chat-error">{error}</div>}
              {emptyProfileBlocked && !lastAdaptedCv && profileTooEmptyToAdapt(lastBaseCv) && (
                <div className="cv-chat-empty-profile" role="alert">
                  <p>Ton profil est vide : ajoute au moins une expérience ou une formation pour que l’IA adapte ton CV. Ton offre reste dans le champ.</p>
                  <div className="cv-chat-empty-profile-actions">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        profileImportRef.current?.openImport();
                        navigate('/app/profil');
                      }}
                      {...analyticsAttrs('cv-chat-cta-empty-profile-import', 'chat', 'primary', 'cta')}
                    >
                      Importer mon CV
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/app/profil')}
                      {...analyticsAttrs('cv-chat-cta-empty-profile-edit', 'chat', 'secondary', 'cta')}
                    >
                      Compléter mon profil
                    </Button>
                  </div>
                </div>
              )}
              <div className="cv-chat-input-bar">
                {(contextDocMeta.length > 0 || contextFiles.length > 0 || contextDocError || contextDocStatus === 'ready') && (
                  <div className="cv-chat-docs">
                    {(contextDocMeta.length ? contextDocMeta : contextFiles).map((doc, index) => {
                      const label = doc.filename || doc.name;
                      return (
                        <span key={`${doc.localName || label}-${doc.localSize || index}`} className="cv-chat-doc-chip">
                          {label}
                          <button
                            type="button"
                            aria-label={`Retirer ${label}`}
                            disabled={contextDocStatus === 'uploading' || adapting || (!!adaptTodoPlan && !lastAdaptedCv)}
                            onClick={() => removeContextFile(index)}
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                    {contextDocStatus === 'ready' && !contextDocError && (
                      <span className="cv-chat-docs-status" role="status">Document ajouté.</span>
                    )}
                    {contextDocError && (
                      <span className="cv-chat-docs-error" role="alert">{contextDocError}</span>
                    )}
                  </div>
                )}
                <CvChatComposer
                  ref={cvChatComposerRef}
                  storageKey={getAdaptDraftStorageKey()}
                  restoreDraft={Boolean(session?.user?.id && view === 'cv' && !lastAdaptedCv && !adaptTodoPlan)}
                  persistDraft={!lastAdaptedCv && !adaptTodoPlan}
                  placeholder={
                    adaptPlanLoading
                      ? 'Préparation de ton plan…'
                      : adaptTodoPlan && !lastAdaptedCv
                        ? "Valide d'abord le plan ci-dessus."
                        : (lastAdaptedCv ? 'Demande un ajustement…' : 'Colle une offre d’emploi…')
                  }
                  disabled={adapting || adaptPlanLoading || (!!adaptTodoPlan && !lastAdaptedCv)}
                  sendBlocked={contextDocStatus === 'uploading'}
                  onSend={handleChatSend}
                  onSaveForLater={!lastAdaptedCv && !adaptTodoPlan ? handleSaveOfferForLater : null}
                  attach={(
                    <ChatAttachMenu
                      isMobile={mobileViewportTooNarrow}
                      disabled={adapting || adaptPlanLoading || contextDocStatus === 'uploading' || (!!adaptTodoPlan && !lastAdaptedCv)}
                      loading={contextDocStatus === 'uploading'}
                      canAdd={() => {
                        if (contextFilesRef.current.length < ADAPT_CONTEXT_MAX_FILES) return true;
                        setContextDocError('3 documents maximum.');
                        return false;
                      }}
                      onPick={addContextFiles}
                    />
                  )}
                />
              </div>
            </div>
            <div className="cv-chat-preview" data-analytics-section="preview">
              {mobileViewportTooNarrow && lastAdaptedCv && (
                <div className="cv-mobile-preview-bar">
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Revenir à la conversation" onClick={() => setMobilePreviewOpen(false)}>
                    <HiArrowLeft size={20} aria-hidden="true" />
                  </Button>
                  <span className="cv-mobile-preview-title">{adaptedExportFilename(posteNom, entrepriseNom)}</span>
                </div>
              )}
              <div className="cv-tpl-scope" style={{ ['--cv-font-heading']: templateOptions?.font && TPL_FONT_SAFE[templateOptions.font] ? TPL_FONT_SAFE[templateOptions.font] : undefined }}>
                <TemplatePicker
                  templates={templatesList}
                  templateId={templateId}
                  templateOptions={templateOptions}
                  onChangeTemplate={(id) => { handleUserPickTemplate(id); trackEvent('template_changed', { template_id: id }); }}
                  onChangeOptions={setTemplateOptions}
                  openOptionsFromSupport={location.state?.supportHighlight?.openTemplateOptions}
                  openOptionsNonce={exportPrepTemplateOptionsNonce}
                  onOptionsModalClosed={handleTemplateOptionsModalAfterClose}
                  optionsPreviewHtml={previewVariant === 'original' ? (originalPreviewHtml || previewHtmlFallback) : (modifiedPreviewHtml || previewHtmlFallback)}
                  optionsPreviewLoading={false}
                  profileLayout={profileLayout}
                  onBetaUnavailable={() => {
                    showError('Crée d’abord un design : active le nouvel éditeur dans Paramètres → Éditeur, puis reviens choisir « Nouvel éditeur » ici.');
                  }}
                  barActions={(
                    <button
                      type="button"
                      className="tpl-btn-bar-extra"
                      aria-label="Exporter en PDF"
                      onClick={downloadBaseCvPdf}
                      disabled={baseCvPdfLoading}
                      title="Télécharger ton CV de profil (sans adaptation) en PDF, avec le template et les options actuels"
                      {...analyticsAttrs('cv-preview-cta-base-pdf', 'preview', 'secondary', 'cta')}
                    >
                      <span className="tpl-btn-bar-extra-icon" aria-hidden>
                        <HiArrowDownTray size={16} strokeWidth={2} />
                      </span>
                      <span className="tpl-bar-btn-label">Exporter en PDF</span>
                    </button>
                  )}
                />
              </div>
              {lastAdaptedCv && adaptRating === null && (
                <div className="adapt-rating-bar">
                  <span className="adapt-rating-label">Ce résultat te convient ?</span>
                  <div className="adapt-rating-btns">
                    {[
                      { value: 'up', label: 'Bien', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg> },
                      { value: 'neutral', label: 'Moyen', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="8" y1="15" x2="16" y2="15"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg> },
                      { value: 'down', label: 'Pas top', svg: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg> },
                    ].map(({ value, label, svg }) => (
                      <button
                        key={value}
                        type="button"
                        className={`adapt-rating-btn adapt-rating-btn--${value}`}
                        onClick={() => {
                          setAdaptRating(value);
                          trackEvent('adaptation_rated', {
                            rating: value,
                            adaptation_id: lastAdaptationId,
                            score_ats: rapport?.score_global,
                          });
                        }}
                        title={label}
                      >
                        {svg}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {adaptRating && (
                <div className="adapt-rating-bar adapt-rating-bar--done">
                  <span className="adapt-rating-thanks">Merci pour ton retour !</span>
                </div>
              )}
              {lastBaseCv && lastAdaptedCv && (
                <div className="preview-variant-row">
                  <div className="preview-variant-toggle-wrap">
                    <button type="button" className={`preview-variant-toggle-btn${previewVariant === 'original' ? ' active' : ''}`} onClick={() => onPreviewVariantChange('original')}>Original</button>
                    <button type="button" className={`preview-variant-toggle-btn${previewVariant === 'modified' ? ' active' : ''}`} onClick={() => onPreviewVariantChange('modified')}>Modifié</button>
                  </div>
                  <span className="preview-editable-hint-inline">Clique sur le texte pour modifier.</span>
                </div>
              )}
              {!lastAdaptedCv && adaptTodoPlan?.languageMismatch && adaptTodoPlan.outputLanguage ? (() => {
                const langCopy = adaptLanguagePreviewCopy(
                  adaptTodoPlan.cvLanguage,
                  adaptTodoPlan.offerLanguage,
                  adaptTodoPlan.outputLanguage,
                  languagePreviewStatus,
                  Boolean(adaptTodoPlan.languageRemembered),
                );
                if (!langCopy) return null;
                return (
                  <p className="cv-preview-lang-banner ds-body-md" role="status">
                    {languagePreviewStatus === 'loading' ? (
                      <span className="cv-lang-spinner" aria-hidden="true" />
                    ) : null}
                    <span>{langCopy.title}</span>
                  </p>
                );
              })() : null}
              {mobileViewportTooNarrow && tourHighlightStepActive && <TourCvExcerpt cv={lastBaseCv} />}
              <div className="preview-wrap" ref={previewWrapRef}>
                <div className="preview-a4-sheet">
                {(() => {
                  if (!isBetaCanvasTemplateId(templateId)) return null;
                  const adaptedShown = lastAdaptedCv || adaptLiveCv;
                  const previewCv = previewVariant === 'modified' && adaptedShown
                    ? adaptedShown
                    : (previewVariant === 'modified' && languagePreviewStatus === 'ready' && languagePreviewCvRef.current
                      ? languagePreviewCvRef.current
                      : lastBaseCv);
                  const source = hasUsableBetaCanvasLayout(previewCv?.layout) ? previewCv.layout : profileLayout;
                  if (!previewCv || !hasUsableBetaCanvasLayout(source)) return null;
                  return (
                    <BetaCvLivePreview
                      templateId={templateId}
                      profileLayout={profileLayout}
                      previewVariant={previewVariant}
                      lastAdaptedCv={adaptedShown}
                      lastBaseCv={lastBaseCv}
                      languagePreviewStatus={languagePreviewStatus}
                      languagePreviewCv={languagePreviewStatus === 'ready' ? languagePreviewCvRef.current : null}
                      freshPreviewPhotoUrl={freshPreviewPhotoUrl}
                      textEditable={Boolean(lastAdaptedCv) && !adapting}
                      onCvChange={handlePreviewCvEdit}
                    />
                  );
                })() || (previewVariant === 'modified' && lastAdaptedCv && !(templateId || '').startsWith('custom_') && ['classic', 'minimal', 'modern', 'bold', 'creative', 'elegant', 'executive'].includes((templateId || '').trim()) ? (
                  <CvEditablePreview
                    cv={{
                      ...lastAdaptedCv,
                      photo_url: freshPreviewPhotoUrl !== undefined ? freshPreviewPhotoUrl : lastAdaptedCv.photo_url,
                    }}
                    baseCv={lastBaseCv}
                    templateId={templateId}
                    layoutRefreshKey={templateKey}
                    templateOptions={templateOptions}
                    showPhoto={(templateId || '').trim() !== 'minimal' && templateOptions?.show_photo !== false}
                    showMotsClesAts={templateOptions?.show_mots_cles_ats === true}
                    onPhotoSessionExpired={handlePhotoSessionExpired}
                    previewHtmlWithInlineCss={modifiedPreviewHtml}
                    onChange={(updatedCv) => {
                      setLastAdaptedCv(updatedCv);
                      trackEvent('cv_manually_edited', { adaptation_id: lastAdaptationId });
                      postRenderHtml({
                        ...templateParams,
                        cv: updatedCv,
                        base_cv: lastBaseCv || undefined,
                        highlight_changes: false,
                      })
                        .then((html) => { setPreviewHtml(html); setModifiedPreviewHtml(html); })
                        .catch(() => {
        /* ignore */
      });
                    }}
                  />
                ) : (
                  <div
                    className={`preview-iframe-wrap${adapting && adaptStreamMode ? ' preview-iframe-wrap--adapt-live' : ''}${!lastAdaptedCv && languagePreviewStatus === 'loading' ? ' preview-iframe-wrap--lang-preview' : ''}${previewFrameReady ? '' : ' preview-iframe-wrap--loading'}`}
                    aria-busy={previewFrameReady ? undefined : true}
                  >
                    <iframe
                      ref={iframeRef}
                      key={`adapt-preview-${previewVariant}-${templateKey}`}
                      title="Aperçu du CV"
                      onLoad={(e) => {
                        resizeIframeToContent(e.target);
                        if (e.target.srcdoc) setPreviewFrameReady(true);
                      }}
                    />
                    {previewFrameReady ? null : (
                      <div className="preview-a4-skeleton" aria-hidden="true">
                        <span /><span /><span /><span /><span /><span />
                      </div>
                    )}
                    {!lastAdaptedCv && languagePreviewStatus === 'loading' ? (
                      <div className="preview-lang-loading" role="status" aria-live="polite">
                        <span className="cv-lang-spinner" aria-hidden="true" />
                        <span className="ds-label-sm">Traduction de l’aperçu…</span>
                      </div>
                    ) : null}
                  </div>
                ))}
                </div>
              </div>
              {exportBlockVisible && lastAdaptedCv && (
                <div className="cv-chat-export" data-analytics-section="export">
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Entreprise"
                    value={entrepriseNom}
                    onChange={(e) => {
                      entrepriseFieldTouchedRef.current = true;
                      setEntrepriseNom(e.target.value);
                    }}
                  />
                  <input type="text" className="input-field" placeholder="Intitulé du poste" value={posteNom} onChange={(e) => setPosteNom(e.target.value)} />
                  {lastAdaptationId && (
                    <select className="input-field" value={sourceOffreValue} onChange={(e) => {
                      const v = e.target.value;
                      setSourceOffreValue(v);
                      const aid = lastAdaptationId;
                      if (!aid) return;
                      if (sourceOffreDebounceRef.current) clearTimeout(sourceOffreDebounceRef.current);
                      const trimmed = v.trim();
                      if (!trimmed) return;
                      sourceOffreDebounceRef.current = setTimeout(() => {
                        apiPatch(`/api/applications/${encodeURIComponent(aid)}`, { source_offre: trimmed }).catch(() => {
        /* ignore */
      });
                      }, 800);
                    }} style={{ maxWidth: '150px' }}>
                      <option value="">Source</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="Site entreprise">Site entreprise</option>
                      <option value="APEC">APEC</option>
                      <option value="Indeed">Indeed</option>
                      <option value="Autre">Autre</option>
                    </select>
                  )}
                  {rapport?.score_global != null && (
                    <>
                      <div className="ats-score-inline">
                        <button
                          type="button"
                          className="ats-score-trigger"
                          onClick={() => {
                            setAtsScoreOpen(true);
                            trackEvent('ats_details_opened', { score: rapport?.score_global });
                          }}
                          aria-expanded={atsScoreOpen}
                          aria-haspopup="dialog"
                          aria-controls="ats-score-modal"
                          {...analyticsAttrs('cv-export-cta-ats', 'export', 'tertiary', 'cta')}
                        >
                          <span className="ats-score-pill-label">Adéquation</span>
                          {rapportBefore?.score_global != null && rapportBefore.score_global !== rapport.score_global ? (
                            <span className="ats-score-value">
                              <span className="ats-score-before">{rapportBefore.score_global}</span>
                              <span className="ats-score-arrow">&rarr;</span>
                              <span className="ats-score-after">{rapport.score_global}/100</span>
                            </span>
                          ) : (
                            <span className="ats-score-value">{rapport.score_global}/100</span>
                          )}
                        </button>
                      </div>
                      {atsScoreOpen && (
                        <div
                          className="ats-score-modal-overlay"
                          role="presentation"
                          onClick={() => setAtsScoreOpen(false)}
                        >
                          <div
                            id="ats-score-modal"
                            className="ats-score-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="ats-score-modal-title"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="ats-score-modal-header">
                              <h3 id="ats-score-modal-title">Adéquation à l’offre - {rapport.score_global}/100</h3>
                              <button
                                type="button"
                                className="ats-score-modal-close"
                                onClick={() => setAtsScoreOpen(false)}
                                aria-label="Fermer"
                              >
                                ×
                              </button>
                            </div>
                            <p className="ats-score-modal-intro">
                              Adéquation à l’offre, sur 100. Chaque ligne est une note sur 100, pondérée pour former le score global.
                            </p>
                            {rapport.detail && (
                              <div className="ats-score-section ats-detail-bars">
                                <strong>Détail par catégorie</strong>
                                {[
                                  { key: 'keyword_coverage', label: 'Mots-clés', weight: 35 },
                                  { key: 'ats_section', label: 'Section ATS', weight: 15 },
                                  { key: 'structure', label: 'Structure', weight: 20 },
                                  { key: 'title_match', label: 'Titre', weight: 15 },
                                  { key: 'skills_match', label: 'Compétences', weight: 15 },
                                ].map(({ key, label, weight }) => (
                                  <div key={key} className="ats-bar-row">
                                    <span className="ats-bar-label">{label} <span className="ats-bar-weight">({weight}%)</span></span>
                                    <div className="ats-bar-track">
                                      <div className="ats-bar-fill" style={{ width: `${rapport.detail[key] || 0}%` }} />
                                    </div>
                                    <span className="ats-bar-value">{rapport.detail[key] ?? 0}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <div className="cv-chat-export-btns">
                    <Button type="button" variant="success" onClick={() => handlePdf()} disabled={exporting} {...analyticsAttrs('cv-export-cta-pdf', 'export', 'primary', 'cta')}>Télécharger le PDF</Button>
                    <Button type="button" variant="secondary" onClick={handleDocx} disabled={exporting || docxExporting} loading={docxExporting} title="Mise en page approchée : le PDF reste le rendu fidèle" {...analyticsAttrs('cv-export-cta-docx', 'export', 'secondary', 'cta')}>Télécharger en Word (.docx)</Button>
                    <span className="cv-chat-export-hint">Word&nbsp;: mise en page approchée</span>
                    <Button type="button" variant="secondary" onClick={handleExportDossier} disabled={exporting} loading={exporting} {...analyticsAttrs('cv-export-cta-dossier', 'export', 'secondary', 'cta')}>
                      {exporting ? (
                        <>
                          <span className="export-spinner" aria-hidden="true" />
                          Export en cours…
                        </>
                      ) : (
                        typeof showDirectoryPicker === 'function' ? 'Dossier complet (choisir un dossier…)' : 'Dossier complet (ZIP)'
                      )}
                    </Button>
                  </div>
                  {exporting && (
                    <p className="cv-chat-export-loading" role="status">Préparation du dossier (PDF, fichiers)…</p>
                  )}
                </div>
              )}
            </div>
          </div>
          {docxNoticeOpen && (
            <div className="cv-docx-notice-layer">
              <DocxExportNoticeModal open onConfirm={confirmDocxNotice} onCancel={() => setDocxNoticeOpen(false)} />
            </div>
          )}
          {exporting && (
            <div className="application-detail-overlay linkedin-sync-overlay export-overlay" role="dialog" aria-modal="true" aria-live="polite" aria-busy="true">
              <div className="linkedin-sync-modal export-modal" onClick={(e) => e.stopPropagation()}>
                <div className="export-overlay-spinner" aria-hidden="true" />
                <h3 style={{ marginTop: '1rem' }}>Export du dossier en cours</h3>
                <p className="profile-subtitle" style={{ marginTop: 0 }}>Génération du PDF et des fichiers…</p>
              </div>
            </div>
          )}

          {cvEditPanelOpen && lastAdaptedCv && (
            <CvEditPanel cv={lastAdaptedCv} onSave={handleSaveCvEdits} onClose={() => setCvEditPanelOpen(false)} />
          )}
        </div>

        <div id="viewCandidatures" className={`view-panel app-page view-candidatures ${view === 'candidatures' ? 'active' : ''}`} style={{ display: view === 'candidatures' ? 'flex' : 'none' }}>
          <PageHeader
            className="page-header-dashboard"
            title="Mes candidatures"
            subtitle="Suis toutes tes candidatures ici. Glisse les cartes pour changer le statut."
            actionsClassName="dashboard-header-actions"
            actions={(
              <>
                <div className="candidatures-add-menu" ref={candidaturesAddMenuRef}>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="btn-new-candidature candidatures-add-menu-trigger"
                    aria-expanded={candidaturesAddMenuOpen}
                    aria-haspopup="menu"
                    aria-controls="candidatures-add-menu"
                    onClick={() => setCandidaturesAddMenuOpen((open) => !open)}
                  >
                    <HiPlus aria-hidden />
                    Ajouter
                    <HiChevronDown aria-hidden className={`candidatures-add-menu-chevron${candidaturesAddMenuOpen ? ' is-open' : ''}`} />
                  </Button>
                  {candidaturesAddMenuOpen && (
                    <div
                      id="candidatures-add-menu"
                      className="candidatures-add-menu-panel"
                      role="menu"
                      aria-label="Ajouter une candidature"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="candidatures-add-menu-item"
                        data-attr="candidatures-header-cta-new"
                        data-track="cta"
                        data-zone="header"
                        data-level="primary"
                        onClick={() => {
                          setCandidaturesAddMenuOpen(false);
                          setSetupModalOpen(true);
                        }}
                      >
                        Nouvelle candidature
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="candidatures-add-menu-item"
                        data-attr="candidatures-header-cta-manual"
                        data-track="cta"
                        data-zone="header"
                        data-level="secondary"
                        onClick={() => {
                          setCandidaturesAddMenuOpen(false);
                          setAddManualModalOpen(true);
                        }}
                      >
                        Hors app
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          />
          {usage && usage.adaptations_used === 0 && (
            <div className="zero-adapt-banner zero-adapt-banner--compact" role="status">
              <span>Tes candidatures apparaîtront ici après une adaptation. Commence par coller une offre sur </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="zero-adapt-banner-link"
                onClick={() => navigate('/app/cv')}
                data-attr="candidatures-banner-cta-adapt"
                data-track="cta"
                data-zone="banner"
                data-level="secondary"
              >
                Adapter mon CV
              </Button>
              <span>.</span>
            </div>
          )}
          <div className="page-content applications-full candidatures-page" data-section="candidatures" data-analytics-section="candidatures_board">
            <div className="candidatures-page-inner">
              <p className="app-card-statut-sr" aria-live="polite">{statutAnnounce}</p>
              {candidaturesError && (
                <div
                  className="candidatures-error"
                  role="alert"
                  aria-live="assertive"
                >
                  <span className="candidatures-error-msg">{candidaturesError}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="candidatures-error-dismiss"
                    onClick={() => setCandidaturesError('')}
                    aria-label="Fermer l’erreur"
                  >
                    Fermer
                  </Button>
                </div>
              )}
              {/* Stats en bande à filets sur une ligne (AXE-1508) : rythme, retours, sans suite. */}
              <section
                className="candidatures-stats"
                data-section="candidatures-stats"
                data-analytics-section="candidatures_stats"
                aria-label="Indicateurs candidatures"
              >
                <div className="candidatures-stats-col">
                  <h3 className="candidatures-stats-title">Mon rythme</h3>
                  {applicationGoal ? (
                    <button
                      type="button"
                      className="candidatures-stats-goal"
                      title="Candidatures envoyées sur la période, archivées comprises. Clic pour modifier l'objectif"
                      aria-label={`Objectif ${goalProgress} sur ${applicationGoal.target} ${GOAL_PERIOD_LABELS[applicationGoal.period]}. Modifier l'objectif`}
                      onClick={openGoalModal}
                    >
                      <span className="candidatures-stats-value">{goalProgress} / {applicationGoal.target}</span>
                      <span className="candidatures-stats-label">{GOAL_PERIOD_LABELS[applicationGoal.period]}</span>
                      <span
                        className="candidatures-stats-progress"
                        aria-hidden="true"
                        style={{ '--goal-progress': `${Math.min(100, Math.round((goalProgress / applicationGoal.target) * 100))}%` }}
                      />
                      <HiPencilSquare aria-hidden="true" className="candidatures-goal-edit" />
                    </button>
                  ) : (
                    <Button type="button" variant="link" size="sm" className="candidatures-stats-goal-empty" onClick={openGoalModal}>
                      Me fixer un objectif
                    </Button>
                  )}
                  <span className="candidatures-stats-item" title="Candidatures envoyées aujourd'hui (date d'envoi, hors « À postuler »)">
                    <span className="candidatures-stats-value">{applicationStats.sentToday}</span>
                    <span className="candidatures-stats-label">aujourd&apos;hui</span>
                  </span>
                  <span className="candidatures-stats-item" title="Moyenne des candidatures envoyées par jour sur les 7 derniers jours, aujourd'hui compris">
                    <span className="candidatures-stats-value">{applicationStats.sentPerDayLast7Days.toLocaleString('fr-FR')}</span>
                    <span className="candidatures-stats-label">/ jour sur 7 j</span>
                  </span>
                </div>
                <div className="candidatures-stats-col">
                  <h3 className="candidatures-stats-title">Retours</h3>
                  <span
                    className="candidatures-stats-item"
                    title="Part des candidatures envoyées ayant reçu une réponse (réponse, entretien, offre ou refus), hors désistements"
                  >
                    <span className="candidatures-stats-value">{applicationStats.responseRatePct == null ? '-' : `${applicationStats.responseRatePct} %`}</span>
                    <span className="candidatures-stats-label">réponse</span>
                  </span>
                  <span
                    className="candidatures-stats-item"
                    title="Moyenne des jours entre envoi et première réponse employeur (nécessite date_reponse, hors désistements)"
                  >
                    <span className="candidatures-stats-value">
                      {applicationStats.avgResponseDays == null ? '-' : `${applicationStats.avgResponseDays} j`}
                    </span>
                    <span className="candidatures-stats-label">délai</span>
                  </span>
                </div>
                <div className="candidatures-stats-col">
                  <h3 className="candidatures-stats-title">Sans suite</h3>
                  <span className="candidatures-stats-item" title="Part des candidatures envoyées refusées par l'employeur (hors désistements)">
                    <span className="candidatures-stats-value">{applicationStats.refusalRatePct == null ? '-' : `${applicationStats.refusalRatePct} %`}</span>
                    <span className="candidatures-stats-label">refus</span>
                  </span>
                  <span className="candidatures-stats-item" title="Part des candidatures envoyées dont tu as quitté le processus">
                    <span className="candidatures-stats-value">{applicationStats.desistementRatePct == null ? '-' : `${applicationStats.desistementRatePct} %`}</span>
                    <span className="candidatures-stats-label">désistements</span>
                  </span>
                </div>
              </section>
              <div className="candidatures-toolbar" data-section="candidatures-toolbar">
                <div className="candidatures-metrics candidatures-metrics--compact" role="group" aria-label="Filtres rapides">
                  <Button
                    type="button"
                    variant={candidaturesMetricFilter === 'relancer' ? 'secondary' : 'ghost'}
                    size="sm"
                    className={`candidatures-metric-chip${applicationStats.toFollowUp > 0 ? ' candidatures-metric-chip--alert' : ''}`}
                    aria-pressed={candidaturesMetricFilter === 'relancer'}
                    title="À postuler ou envoyée depuis 14 jours ou plus. Clic pour filtrer"
                    onClick={() => setCandidaturesMetricFilter((f) => (f === 'relancer' ? null : 'relancer'))}
                  >
                    <span className="candidatures-metric-chip-label">À relancer</span>
                    <span className="candidatures-metric-chip-value">{applicationStats.toFollowUp}</span>
                  </Button>
                  {candidaturesMetricFilter === 'relancer' && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="candidatures-metric-clear"
                      onClick={() => setCandidaturesMetricFilter(null)}
                    >
                      Afficher tout
                    </Button>
                  )}
                  <span className="candidatures-metric-total" title="Candidatures non archivées">
                    {applicationStats.total} candidature{applicationStats.total !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="candidatures-controls" data-section="candidatures-controls">
                  <Button
                    type="button"
                    variant={showArchived ? 'secondary' : 'ghost'}
                    size="sm"
                    className="candidatures-metric-chip applications-archived-chip"
                    aria-pressed={showArchived}
                    title={showArchived ? 'Masquer les candidatures archivées' : 'Afficher les candidatures archivées'}
                    onClick={() => setShowArchived((v) => !v)}
                  >
                    <span className="candidatures-metric-chip-label">Archivées</span>
                    <span className="candidatures-metric-chip-value">{allApplications.filter((a) => a.archived).length}</span>
                  </Button>
                  <div className="applications-search-wrap">
                    <input
                      type="search"
                      className="applications-search"
                      placeholder="Rechercher"
                      title="Rechercher par poste, entreprise, source ou date"
                      value={applicationSearchQuery}
                      onChange={(e) => setApplicationSearchQuery(e.target.value)}
                      aria-label="Filtrer les candidatures"
                      data-attr="candidatures-controls-input-search"
                      data-track="input"
                      data-zone="controls"
                      data-level="tertiary"
                    />
                    {applicationSearchDebounced && (
                      <span className="applications-search-count">
                        {filteredNonArchivedCount} résultat{filteredNonArchivedCount !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {/* Rien à lister : l'état vide prend la place, pas de tableau vide au-dessus. */}
              {(applications.some((a) => !a.archived) || showArchived) && (
              <div className="candidatures-board">
                <div className="kanban-board" data-section="candidatures-board-desktop" aria-label="Tableau kanban des candidatures">
                  {KANBAN_COLUMNS.map((col) => {
                    const columnApps = filteredApplications.filter((app) => {
                      if (app.archived) return false;
                      const s = app.statut in STATUT_LABELS ? app.statut : 'candidature_envoyee';
                      return (s === 'a_postuler' ? 'candidature_envoyee' : s) === col.id;
                    });
                    return (
                      <div
                        key={col.id}
                        className={`kanban-column kanban-column--${col.id} ${kanbanDragOverColumn === col.id ? 'drag-over' : ''}`}
                        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setKanbanDragOverColumn(col.id); }}
                        onDragLeave={() => setKanbanDragOverColumn(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setKanbanDragOverColumn(null);
                          const appId = e.dataTransfer.getData('application/id');
                          const app = applications.find((a) => a.id === appId);
                          if (app) handleKanbanDrop(col.id, app);
                        }}
                      >
                        <div className="kanban-column-header">
                          <span className="kanban-column-title">{col.label}</span>
                          <span className="kanban-column-count">{columnApps.length}</span>
                        </div>
                        <div className="kanban-column-cards">
                          {columnApps.map((app) => (
                            <CandidatureBoardCard
                              key={app.id}
                              app={app}
                              variant="kanban"
                              isDragging={kanbanDraggedId === app.id}
                              justAdded={justAddedAppId === app.id}
                              onView={() => openApplicationDetail(app.id)}
                              onArchive={() => handleArchive(app.id, true)}
                              onAdapt={() => adaptSavedOffer(app)}
                              onMarkSent={() => handleStatutChange(app.id, 'candidature_envoyee')}
                              onStatutChange={(statut) => handleKanbanDrop(statut, app)}
                              onDragStart={(e) => {
                                setKanbanDraggedId(app.id);
                                e.dataTransfer.setData('application/id', app.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => setKanbanDraggedId(null)}
                            />
                          ))}
                          {columnApps.length === 0 && (
                            <div className="kanban-column-empty" aria-hidden="true">
                              Glisse une carte ici
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div
                  className="candidatures-list-mobile"
                  data-section="candidatures-list-mobile"
                  data-analytics-section="candidatures_list_mobile"
                  aria-label="Liste des candidatures par statut"
                >
                  {KANBAN_COLUMNS.map((col) => {
                    const sectionApps = filteredApplications.filter((app) => {
                      if (app.archived) return false;
                      const s = app.statut in STATUT_LABELS ? app.statut : 'candidature_envoyee';
                      return (s === 'a_postuler' ? 'candidature_envoyee' : s) === col.id;
                    });
                    if (sectionApps.length === 0) return null;
                    const collapsed = !!collapsedListSections[col.id];
                    return (
                      <section
                        key={col.id}
                        className={`candidatures-list-section candidatures-list-section--${col.id}`}
                        aria-labelledby={`candidatures-list-${col.id}`}
                      >
                        <h3 className="candidatures-list-section-title" id={`candidatures-list-${col.id}`}>
                          <button
                            type="button"
                            className="candidatures-list-section-toggle"
                            aria-expanded={!collapsed}
                            aria-controls={`candidatures-list-cards-${col.id}`}
                            onClick={() => setCollapsedListSections((c) => ({ ...c, [col.id]: !c[col.id] }))}
                          >
                            <span>{col.label}</span>
                            <span className="candidatures-list-section-count">{sectionApps.length}</span>
                            <HiChevronDown aria-hidden="true" className="candidatures-list-section-chevron" />
                          </button>
                        </h3>
                        <div className="candidatures-list-section-cards" id={`candidatures-list-cards-${col.id}`} hidden={collapsed}>
                          {sectionApps.map((app) => (
                            <CandidatureBoardCard
                              key={app.id}
                              app={app}
                              variant="list"
                              justAdded={justAddedAppId === app.id}
                              onView={() => openApplicationDetail(app.id)}
                              onArchive={() => handleArchive(app.id, true)}
                              onAdapt={() => adaptSavedOffer(app)}
                              onMarkSent={() => handleStatutChange(app.id, 'candidature_envoyee')}
                              onStatutChange={(statut) => handleKanbanDrop(statut, app)}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
              )}
            {applications.filter((a) => !a.archived).length === 0 && !showArchived && (
              <div className="applications-empty-state">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.5" style={{ marginBottom: '1rem' }}>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15l3-3 3 3"/>
                </svg>
                <h3>Pas encore de candidature</h3>
                <p>Adapte ton CV à une offre d'emploi pour créer ta première candidature.</p>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/app/cv')}
                  data-attr="candidatures-empty-cta-start"
                  data-track="cta"
                  data-zone="empty"
                  data-level="primary"
                >
                  Lancer ma première candidature
                </Button>
              </div>
            )}
            {applicationSearchDebounced && filteredNonArchivedCount === 0 && applications.filter((a) => !a.archived).length > 0 && (
              <div className="applications-empty-state applications-search-empty">
                <p>Aucun résultat pour « {applicationSearchDebounced} ».</p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setApplicationSearchQuery('')}
                  data-attr="candidatures-search-empty-cta-clear"
                  data-track="cta"
                  data-zone="empty"
                  data-level="secondary"
                >
                  Effacer la recherche
                </Button>
              </div>
            )}
            {showArchived && filteredArchived.length > 0 && (
              <div className="kanban-archived">
                <h3 className="kanban-archived-title">Archivées</h3>
                <div className="kanban-archived-list">
                  {filteredArchived.map((app) => (
                    <CandidatureBoardCard
                      key={app.id}
                      app={app}
                      variant="list"
                      onView={() => openApplicationDetail(app.id)}
                      onUnarchive={() => handleArchive(app.id, false)}
                      onStatutChange={(statut) => handleStatutChange(app.id, statut)}
                    />
                  ))}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>

        {goalModalOpen && (
          <div className="application-detail-overlay setup-modal-overlay" onClick={() => setGoalModalOpen(false)} role="dialog" aria-modal="true" aria-labelledby="goal-modal-title">
            <div className="setup-modal" onClick={(e) => e.stopPropagation()}>
              <h2 id="goal-modal-title">Mon objectif de candidatures</h2>
              <p className="setup-modal-intro">La progression compte les candidatures envoyées sur la période en cours.</p>
              <form onSubmit={(e) => {
                e.preventDefault();
                const target = parseInt(goalDraft.target, 10);
                if (!Number.isInteger(target) || target < 1 || target > 100) {
                  setCandidaturesError('Choisis un objectif entre 1 et 100 candidatures.');
                  return;
                }
                saveApplicationGoal({ target, period: goalDraft.period });
              }}>
                <label className="setup-field">
                  <span>Nombre de candidatures</span>
                  <input type="number" min={1} max={100} value={goalDraft.target} onChange={(e) => setGoalDraft((d) => ({ ...d, target: e.target.value }))} />
                </label>
                <label className="setup-field">
                  <span>Période</span>
                  <select value={goalDraft.period} onChange={(e) => setGoalDraft((d) => ({ ...d, period: e.target.value }))}>
                    <option value="day">Par jour</option>
                    <option value="week">Par semaine (lundi à dimanche)</option>
                    <option value="month">Par mois</option>
                  </select>
                </label>
                <div className="setup-modal-actions">
                  <Button type="submit" variant="primary" disabled={goalSaving} loading={goalSaving}>Enregistrer</Button>
                  {applicationGoal ? (
                    <Button type="button" variant="tertiary" disabled={goalSaving} onClick={() => saveApplicationGoal(null)}>Retirer l’objectif</Button>
                  ) : null}
                  <Button type="button" variant="secondary" onClick={() => setGoalModalOpen(false)}>Annuler</Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup : Ajouter une candidature hors app */}
        {addManualModalOpen && (
          <div className="application-detail-overlay setup-modal-overlay" onClick={() => setAddManualModalOpen(false)} role="dialog" aria-modal="true" aria-labelledby="add-manual-modal-title">
            <div className="setup-modal add-manual-modal" onClick={(e) => e.stopPropagation()}>
              <h2 id="add-manual-modal-title">Ajouter une candidature (hors app)</h2>
              <p className="setup-modal-intro">Tu as postulé ailleurs ? Saisis les infos pour suivre cette candidature dans le tableau.</p>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const poste = addManualPoste.trim();
                const entreprise = addManualEntreprise.trim();
                if (!poste && !entreprise) {
                  showError('Renseigne au moins le poste ou l\'entreprise.');
                  return;
                }
                setAddManualSubmitting(true);
                hideError();
                try {
                  const data = await apiPost('/api/applications', {
                    poste,
                    entreprise,
                    statut: addManualStatut,
                    source_offre: addManualSource.trim() || undefined,
                  });
                  const appId = data.id;
                  for (const { type, file } of [
                    { type: 'lettre', file: addManualPdfLettre },
                    { type: 'cv', file: addManualPdfCv },
                    { type: 'fiche', file: addManualPdfFiche },
                  ]) {
                    if (file && (file.type === 'application/pdf' || (file.name || '').toLowerCase().endsWith('.pdf'))) {
                      const form = new FormData();
                      form.append('type', type);
                      form.append('file', file);
                      await apiPostFormData(`/api/applications/${encodeURIComponent(appId)}/upload-doc`, form);
                    }
                  }
                  loadApplications();
                  setJustAddedAppId(appId);
                  setAddManualModalOpen(false);
                  setAddManualPoste('');
                  setAddManualEntreprise('');
                  setAddManualStatut('candidature_envoyee');
                  setAddManualSource('');
                  setAddManualPdfLettre(null);
                  setAddManualPdfCv(null);
                  setAddManualPdfFiche(null);
                } catch (err) {
                  showError(err.message || 'Impossible d\'ajouter la candidature.');
                } finally {
                  setAddManualSubmitting(false);
                }
              }}>
                <label className="setup-field">
                  <span>Intitulé du poste</span>
                  <input type="text" value={addManualPoste} onChange={(e) => setAddManualPoste(e.target.value)} placeholder="ex. Analyste Risk & Contrôle" />
                </label>
                <label className="setup-field">
                  <span>Entreprise</span>
                  <input type="text" value={addManualEntreprise} onChange={(e) => setAddManualEntreprise(e.target.value)} placeholder="ex. Société Dupont" />
                </label>
                <label className="setup-field">
                  <span>Statut</span>
                  <select value={addManualStatut} onChange={(e) => setAddManualStatut(e.target.value)}>
                    {Object.entries(STATUT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label className="setup-field">
                  <span>Source de l&apos;offre (optionnel)</span>
                  <input type="text" value={addManualSource} onChange={(e) => setAddManualSource(e.target.value)} placeholder="ex. LinkedIn, Indeed…" />
                </label>
                <div className="setup-field setup-field-docs">
                  <span className="setup-field-label">Documents (optionnel)</span>
                  <p className="setup-field-hint">Joins tes PDF pour y accéder depuis le dashboard.</p>
                  <label className="setup-file-label">
                    <span>Lettre de motivation (PDF)</span>
                    <input type="file" accept=".pdf,application/pdf" onChange={(e) => setAddManualPdfLettre(e.target.files?.[0] || null)} />
                    {addManualPdfLettre && <span className="setup-file-name">{addManualPdfLettre.name}</span>}
                  </label>
                  <label className="setup-file-label">
                    <span>CV (PDF)</span>
                    <input type="file" accept=".pdf,application/pdf" onChange={(e) => setAddManualPdfCv(e.target.files?.[0] || null)} />
                    {addManualPdfCv && <span className="setup-file-name">{addManualPdfCv.name}</span>}
                  </label>
                  <label className="setup-file-label">
                    <span>Fiche de poste (PDF)</span>
                    <input type="file" accept=".pdf,application/pdf" onChange={(e) => setAddManualPdfFiche(e.target.files?.[0] || null)} />
                    {addManualPdfFiche && <span className="setup-file-name">{addManualPdfFiche.name}</span>}
                  </label>
                </div>
                <div className="setup-modal-actions">
                  <Button type="submit" variant="primary" disabled={addManualSubmitting} loading={addManualSubmitting}>
                    {addManualSubmitting ? 'Ajout…' : 'Ajouter'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setAddManualModalOpen(false)}>Annuler</Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Popup Setup : Nouvelle Candidature */}
        {setupModalOpen && (
          <div className="application-detail-overlay setup-modal-overlay" onClick={() => setSetupModalOpen(false)} role="dialog" aria-modal="true" aria-labelledby="setup-modal-title">
            <div className="setup-modal" onClick={(e) => e.stopPropagation()}>
              <h2 id="setup-modal-title">Nouvelle Candidature</h2>
              <p className="setup-modal-intro">Renseigne l&apos;entreprise et la fiche de poste. L&apos;IA adaptera ton CV dans l&apos;espace de travail.</p>
              <label className="setup-field">
                <span>Nom de l&apos;entreprise</span>
                <Input type="text" value={setupEntreprise} onChange={(e) => setSetupEntreprise(e.target.value)} placeholder="ex. Société Dupont" />
              </label>
              <label className="setup-field">
                <span>Intitulé du poste (optionnel, améliore le score ATS)</span>
                <Input type="text" value={setupPoste} onChange={(e) => setSetupPoste(e.target.value)} placeholder="ex. Analyste Risk & Contrôle" />
              </label>
              <label className="setup-field">
                <span>Lien ou texte de la fiche de poste</span>
                <textarea value={setupFiche} onChange={(e) => setSetupFiche(e.target.value)} placeholder="Colle le lien de l'annonce ou le texte de l'offre…" rows={6} />
              </label>
              <div className="setup-modal-actions">
                <Button type="button" variant="primary" onClick={async () => {
                  const fiche = setupFiche.trim();
                  const ent = setupEntreprise.trim();
                  const pos = setupPoste.trim();
                  trackEvent('adapt_cta_clicked', {
                    source: 'setup_modal',
                    desc_word_count: fiche.split(/\s+/).filter(Boolean).length,
                  });
                  setSetupModalOpen(false);
                  setSetupEntreprise('');
                  setSetupPoste('');
                  setSetupFiche('');
                  navigate('/app/cv');
                  hideError();
                  resetAdaptationWorkspace();
                  setEntrepriseNom(ent);
                  setPosteNom(pos);
                  setAnnonce(fiche);
                  setAdaptRating(null);
                  openPhase2AfterFirstAdaptRef.current = true;
                  const userPreview = fiche.slice(0, 300) + (fiche.length > 300 ? '…' : '');
                  setChatMessages([{ role: 'user', content: userPreview }]);
                  try {
                    setAdapting(true);
                    const langMeta = await apiPost('/api/adapt-language', {
                      description: fiche,
                      titre: pos || undefined,
                      entreprise: ent || undefined,
                    }, { timeoutMs: ADAPT_PLAN_TIMEOUT_MS });
                    if (shouldPromptLanguageChoice(langMeta.cv_language, langMeta.offer_language)) {
                      const autoLang = resolveAdaptLanguageAutoChoice(true, session?.user?.id);
                      if (!autoLang.prompt && autoLang.outputLanguage) {
                        await runDirectAdaptFromSetup({
                          fiche,
                          pos,
                          ent,
                          userPreview,
                          outputLanguage: autoLang.outputLanguage,
                        });
                        return;
                      }
                      setAdapting(false);
                      pendingAdaptAfterLanguageRef.current = { type: 'setup', fiche, pos, ent, userPreview };
                      setAdaptLanguageMeta({
                        cvLanguage: langMeta.cv_language,
                        offerLanguage: langMeta.offer_language,
                      });
                      setAdaptLanguageModalOpen(true);
                      return;
                    }
                    await runDirectAdaptFromSetup({
                      fiche,
                      pos,
                      ent,
                      userPreview,
                      outputLanguage: 'cv',
                    });
                  } catch (e) {
                    openPhase2AfterFirstAdaptRef.current = false;
                    if (e.status === 402 || (e.status === 403 && (e.message || '').toLowerCase().includes('plafond')) || (e.message && e.message.includes('épuisé'))) {
                      setUpgradeModalVisible(true);
                    } else {
                      showError(e.message || "Erreur lors de l'adaptation.");
                    }
                    setChatMessages([
                      { role: 'user', content: userPreview },
                      { role: 'assistant', content: 'Erreur : ' + (e.message || '') },
                    ]);
                    setAdapting(false);
                  }
                }} disabled={!setupFiche.trim()}>
                  Démarrer l&apos;adaptation
                </Button>
                <Button type="button" variant="secondary" onClick={() => setSetupModalOpen(false)}>Annuler</Button>
              </div>
            </div>
          </div>
        )}

        <div id="viewProfil" className={`view-panel app-page view-profil ${view === 'profil' ? 'active' : ''}`} style={{ display: view === 'profil' ? 'flex' : 'none' }}>
          <PageHeader title="Profil" subtitle="Ton CV de base : chaque adaptation part de ces informations.">
            {usage && usage.adaptations_used === 0 && (
              <div className="zero-adapt-banner zero-adapt-banner--compact" role="status">
                <span>Pour adapter ton CV à une offre, va sur </span>
                <button type="button" className="zero-adapt-banner-link" onClick={() => navigate('/app/cv')}>Adapter mon CV</button>
                <span> et colle l’annonce.</span>
              </div>
            )}
          </PageHeader>
          <div className="page-content" data-analytics-section="profil_editor">
            <ProfileView ref={profileImportRef} isActive={view === 'profil'} onSaveSuccess={handleProfileSaveSuccess} session={session} refreshKey={profileRefreshKey} usage={usage} onUpgradeClick={handleUpgradeClick} onUsageRefresh={loadUsage} onBillingPortalClick={() => setManageSubscriptionModalOpen(true)} templatesList={templatesList} templateId={templateId} templateOptions={templateOptions} onTemplateIdChange={handleUserPickTemplate} onTemplateOptionsChange={setTemplateOptions} onPhotoSessionExpired={handlePhotoSessionExpired} />
          </div>
        </div>

        <div id="viewSettings" className={`view-panel app-page view-settings ${view === 'settings' ? 'active' : ''}`} style={{ display: view === 'settings' ? 'flex' : 'none' }} data-analytics-section="settings_page">
          <AccountTabs />
          <PageHeader title="Paramètres" subtitle="Compte, export PDF, éditeur et confidentialité." />
          <div className="page-content">
            <SettingsView
              session={session}
              usage={usage}
              templateId={templateId}
              templatesList={templatesList}
              onUpgradeClick={handleUpgradeClick}
              onBillingPortalClick={() => setManageSubscriptionModalOpen(true)}
              onUsageRefresh={loadUsage}
              onCookieSettingsClick={() => {
                if (typeof window.axelOpenCookieSettings === 'function') window.axelOpenCookieSettings();
              }}
            />
            {/* Téléphone : pas de menu compte dans la barre du haut, la déconnexion est ici (AXE-1302). */}
            {mobileViewportTooNarrow && (
              <div className="account-mobile-signout">
                <Button type="button" variant="secondary" fullWidth onClick={() => setSignOutConfirmOpen(true)} {...analyticsAttrs('settings-cta-signout-mobile', 'account', 'secondary', 'cta')}>
                  Se déconnecter
                </Button>
              </div>
            )}
          </div>
        </div>

        <div id="viewSupport" className={`view-panel app-page view-support ${view === 'support' ? 'active' : ''}`} style={{ display: view === 'support' ? 'flex' : 'none' }} data-analytics-section="support_page">
          <AccountTabs />
          <div className="support-hero">
            <h1 className="support-hero-title">Support</h1>
            <p className="support-hero-subtitle">
              On t&apos;aide à tirer le meilleur de AxeL Job. Sujets fréquents ci-dessous, ouvre un ticket pour une réponse par email, ou écris-nous à{' '}
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
          </div>
          <div className="page-content support-page-content">
            <section className="support-usecases">
              <h2 className="support-section-title">Use cases classiques</h2>
              <div className="support-usecase-grid">
                {SUPPORT_TOPICS.map((topic) => {
                  const Icon = topic.icon;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      className="support-usecase-card support-usecase-card--clickable"
                      onClick={() => {
                        const t = mobileViewportTooNarrow && topic.mobile ? { ...topic, ...topic.mobile } : topic;
                        navigate(t.route, { state: { supportHighlight: { route: t.route, selector: t.selector, title: t.bubbleTitle, content: t.bubbleContent, position: t.position, ...(t.preview && { preview: true }), ...(t.openTemplateOptions && { openTemplateOptions: true }) } } });
                      }}
                      {...analyticsAttrs(`support-topic-${topic.id}`, 'topic', 'tertiary', 'nav')}
                    >
                      <div className="support-usecase-icon-wrap">
                        <Icon className="support-usecase-icon" aria-hidden />
                      </div>
                      <h3 className="support-usecase-title">{topic.title}</h3>
                      <p className="support-usecase-desc">{topic.description}</p>
                    </button>
                  );
                })}
              </div>
            </section>
            <SupportTicketSection />
            {usage?.is_support && <SupportTicketsAdmin />}
            {usage?.is_support && <SupportReplySection />}
          </div>
        </div>

        <div
          id="viewMonitoring"
          className={`view-panel app-page view-monitoring ${view === 'monitoring' ? 'active' : ''}`}
          style={{ display: view === 'monitoring' ? 'flex' : 'none' }}
          data-analytics-section="monitoring_dashboard"
        >
          <MonitoringDashboard usage={usage} />
        </div>

        <div
          id="viewParcours"
          className={`view-panel app-page view-monitoring ${view === 'parcours' ? 'active' : ''}`}
          style={{ display: view === 'parcours' ? 'flex' : 'none' }}
          data-analytics-section="customer_journeys"
        >
          <CustomerJourneys usage={usage} />
        </div>

        {applicationDetailId && (
          <ApplicationDetailModal
            applicationDetailId={applicationDetailId}
            applications={applications}
            onClose={closeApplicationDetail}
            onPosteUpdated={loadApplications}
            letterGenEnabled={usage?.plan === 'pro' || !!usage?.paywall_disabled}
            onUpgradeClick={handleUpgradeClick}
          />
        )}

        {statutModalType === 'refus' && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => { setStatutModalType(null); setStatutModalAppId(null); setStatutModalApp(null); }} role="dialog" aria-modal="true">
            <div className="linkedin-sync-modal quali-modal" onClick={(e) => e.stopPropagation()}>
              <h3>Pourquoi sans suite ?</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>Refus de l’employeur ou processus que tu as quitté : indique la raison si tu la connais (optionnel).</p>
              {statutModalApp && <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>{statutModalApp.entreprise} - {statutModalApp.poste}</p>}
              <label className="input-label">Type de raison</label>
              <Combobox
                value={refusRaisonType}
                onChange={setRefusRaisonType}
                options={getRefusRaisonOptions(allApplications)}
                maxLength={60}
                placeholder="Choisis ou tape une raison"
                addLabel="Ajouter la raison"
              />
              <label className="input-label">Précisions (texte libre)</label>
              <textarea className="input-field" value={refusRaison} onChange={(e) => setRefusRaison(e.target.value)} rows={3} placeholder={refusRaisonType === DESISTEMENT_RAISON ? 'Pourquoi as-tu quitté le processus ? (optionnel)' : 'Optionnel'} />
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button type="button" variant="primary" onClick={() => submitRefusModal(false)} disabled={statutModalSubmitting} loading={statutModalSubmitting}>
                  {statutModalSubmitting ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => submitRefusModal(true)} disabled={statutModalSubmitting}>
                  Passer (refus sans détail)
                </Button>
                <Button type="button" variant="secondary" onClick={() => { setStatutModalType(null); setStatutModalAppId(null); setStatutModalApp(null); }}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}

        <AdaptLanguageChoiceDialog
          open={adaptLanguageModalOpen}
          cvLanguage={adaptLanguageMeta?.cvLanguage}
          offerLanguage={adaptLanguageMeta?.offerLanguage}
          rememberDefault={Boolean(getAdaptLanguagePreference(session?.user?.id))}
          onKeepCv={(opts) => applyAdaptLanguageChoice('cv', opts)}
          onUseOffer={(opts) => applyAdaptLanguageChoice('offer', opts)}
        />

        <UpgradeScreen
          open={upgradeScreenOpen}
          onClose={closeUpgradeScreen}
          onCheckout={(period, immediateStart) => { closeUpgradeScreen(); handleStartCheckout(period, immediateStart); }}
          checkoutLoading={checkoutLoading}
          quarterlyAvailable={Boolean(usage?.pro_quarterly_available)}
        />

        {proModalVisible && usage?.plan === 'pro' && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => setProModalVisible(false)} role="dialog" aria-modal="true">
            <div className="linkedin-sync-modal upgrade-modal pro-details-modal" onClick={(e) => e.stopPropagation()}>
              <div className="pro-badge-big">Pro</div>
              <h3>Tu es abonné Pro</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>
                Tu profites de tous les avantages du forfait Pro.
              </p>
              <ul className="pro-features-list">
                <li><span className="pro-check"><HiCheck size={14} strokeWidth={2.5} /></span>Adaptations IA illimitées</li>
                <li><span className="pro-check"><HiCheck size={14} strokeWidth={2.5} /></span>Suivi de candidatures illimité</li>
                <li><span className="pro-check"><HiCheck size={14} strokeWidth={2.5} /></span>Lettre de motivation ciblée</li>
              </ul>
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem', flexDirection: 'column', gap: '0.5rem' }}>
                <Button type="button" variant="secondary" onClick={() => { setProModalVisible(false); handleManageSubscriptionClick(); }} disabled={checkoutLoading} loading={checkoutLoading}>
                  {checkoutLoading ? 'Redirection…' : 'Gérer mon abonnement / Annuler'}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setProModalVisible(false)}>
                  Fermer
                </Button>
              </div>
            </div>
          </div>
        )}

        {signOutConfirmOpen && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => setSignOutConfirmOpen(false)} role="dialog" aria-modal="true" aria-labelledby="signout-confirm-title">
            <div className="linkedin-sync-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="signout-confirm-title">Déconnexion</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>Tu es sûr de vouloir te déconnecter ?</p>
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button type="button" variant="primary" onClick={handleSignOut}>Oui, me déconnecter</Button>
                <Button type="button" variant="secondary" onClick={() => setSignOutConfirmOpen(false)}>Annuler</Button>
              </div>
            </div>
          </div>
        )}

        {firstOfferNudgeOpen && !upgradeScreenOpen && session?.user?.id && usage?.adaptations_used === 0 && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => setFirstOfferNudgeOpen(false)} role="dialog" aria-modal="true" aria-labelledby="first-offer-nudge-title">
            <div className="linkedin-sync-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="first-offer-nudge-title">Colle une première offre</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>
                C’est l’étape qui adapte ton CV à un poste réel. Va sur « Adapter mon CV », colle le texte de l’annonce (ou le lien) dans le champ en bas, puis envoie.
              </p>
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    setFirstOfferNudgeOpen(false);
                    navigate('/app/cv');
                    requestAnimationFrame(() => cvChatComposerRef.current?.focus());
                    trackEvent('first_offer_nudge_cta', { action: 'go_cv' });
                  }}
                  {...analyticsAttrs('cv-nudge-cta-go', 'nudge', 'primary', 'cta')}
                >
                  Coller une offre
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setFirstOfferNudgeOpen(false);
                    try {
                      localStorage.setItem(`cv_bot_first_offer_nudge_dismissed_${session.user.id}`, '1');
                    } catch (_) { /* ignore */ }
                    trackEvent('first_offer_nudge_cta', { action: 'dismiss' });
                  }}
                  {...analyticsAttrs('cv-nudge-cta-dismiss', 'nudge', 'secondary', 'cta')}
                >
                  Plus tard
                </Button>
              </div>
            </div>
          </div>
        )}

        {manageSubscriptionModalOpen && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => setManageSubscriptionModalOpen(false)} role="dialog" aria-modal="true" aria-labelledby="manage-sub-title">
            <div className="linkedin-sync-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="manage-sub-title">Gérer mon abonnement</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>Tu seras redirigé vers le portail de gestion. Si tu envisages d&apos;annuler, peux-tu nous dire pourquoi ? (optionnel)</p>
              <label className="input-label" style={{ display: 'block', marginTop: '0.75rem' }}>Raison</label>
              <select className="input-field" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} style={{ width: '100%', marginTop: '0.25rem' }}>
                <option value="">- Choisir -</option>
                <option value="trop_cher">Trop cher</option>
                <option value="pas_utile">Pas utile pour moi</option>
                <option value="autre">Autre</option>
              </select>
              <label className="input-label" style={{ display: 'block', marginTop: '0.75rem' }}>Commentaire (optionnel)</label>
              <textarea className="input-field" value={cancelReasonText} onChange={(e) => setCancelReasonText(e.target.value)} placeholder="Ton avis nous aide à nous améliorer…" rows={2} style={{ width: '100%', marginTop: '0.25rem', resize: 'vertical' }} />
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button type="button" variant="primary" onClick={handleManageSubscriptionConfirm} disabled={checkoutLoading} loading={checkoutLoading}>{checkoutLoading ? 'Redirection…' : 'Accéder au portail'}</Button>
                <Button type="button" variant="secondary" onClick={() => setManageSubscriptionModalOpen(false)}>Annuler</Button>
              </div>
            </div>
          </div>
        )}

        {statutModalType === 'interview' && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => { setStatutModalType(null); setStatutModalAppId(null); setStatutModalApp(null); }} role="dialog" aria-modal="true">
            <div className="linkedin-sync-modal quali-modal" onClick={(e) => e.stopPropagation()}>
              <h3>Entretien - quelques infos (optionnel)</h3>
              <p className="profile-subtitle" style={{ marginTop: 0 }}>Pour ton suivi : étape de l’entretien, mode et ressenti. Tu retrouves tous les entretiens dans le détail de la candidature.</p>
              {statutModalApp && <p style={{ fontSize: '0.9rem', color: 'var(--muted)' }}>{statutModalApp.entreprise} - {statutModalApp.poste}</p>}
              <InterviewFields value={interviewDraft} onChange={setInterviewDraft} stageOptions={getInterviewStageOptions(applications)} />
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button type="button" variant="primary" onClick={() => submitInterviewModal(false)} disabled={statutModalSubmitting || !interviewDraft.etape.trim()} loading={statutModalSubmitting} title={interviewDraft.etape.trim() ? undefined : 'Choisis l’étape de l’entretien'}>
                  {statutModalSubmitting ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => submitInterviewModal(true)} disabled={statutModalSubmitting}>
                  Passer (entretien sans détail)
                </Button>
                <Button type="button" variant="secondary" onClick={() => { setStatutModalType(null); setStatutModalAppId(null); setStatutModalApp(null); }}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}

        {session && onboardingChecked && !needsOnboarding && isCvView && (
          <>
            <GuidedTour key={`tour-p1-${guidedTourUid}-${tourRestartKey}-${phase1DismissForAdaptKey}`} steps={mobileViewportTooNarrow ? TOUR_STEPS_MOBILE_PHASE1 : TOUR_STEPS_PHASE1} tourKey={tourKeyPhase1} autoOpenDelayMs={0} onStepChange={handleTourStepChange} paused={upgradeScreenOpen || manageSubscriptionModalOpen} />
            <GuidedTour
              key={`tour-p2-${guidedTourUid}-${tourRestartKey}`}
              steps={mobileViewportTooNarrow ? TOUR_STEPS_MOBILE_PHASE2 : TOUR_STEPS_PHASE2}
              tourKey={tourKeyPhase2}
              enableAutoOpen={false}
              openTrigger={phase2TourOpenTrigger}
              onStepChange={handleTourPhase2StepChange}
              // Jamais pendant un chargement : la 2e partie attend la fin de l'adaptation.
              paused={upgradeScreenOpen || manageSubscriptionModalOpen || adapting || adaptPlanLoading}
            />
          </>
        )}

        {session && location.state?.supportHighlight && (pathname === location.state.supportHighlight.route || pathname.startsWith(location.state.supportHighlight.route + '/')) && (
          <SupportHighlight
            selector={location.state.supportHighlight.selector}
            title={location.state.supportHighlight.title}
            content={location.state.supportHighlight.content}
            position={location.state.supportHighlight.position}
            onClose={() => navigate(pathname, { replace: true, state: {} })}
          />
        )}

        {exportAtsBlockModalOpen && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={closeExportAtsBlockModal} role="dialog" aria-modal="true" aria-labelledby="export-ats-block-title">
            <div className="linkedin-sync-modal export-ats-block-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="export-ats-block-title">Avant l&apos;export</h3>
              {exportAtsBlockModalShowMotsCles ? (
                <>
                  <p className="export-ats-block-lead">
                    Le <strong>bloc mots-clés ATS</strong> est <strong>activé</strong> pour cet export : une section en bas du CV reprend des termes utiles aux logiciels de tri.
                    Le texte est volontairement très discret (couleur proche du fond) : un recruteur qui ouvre le PDF voit surtout le titre de section, pas une liste de mots en évidence.
                  </p>
                  <p className="export-ats-block-muted">
                    Ça peut aider le parsing automatique lorsque les mots correspondent bien à ton profil et à l&apos;annonce. En revanche, certains recruteurs n&apos;aiment pas l&apos;idée d&apos;un bloc « caché » - le risque est faible si les termes restent honnêtes, mais c&apos;est toi qui valides ce compromis avant d&apos;envoyer le CV.
                  </p>
                </>
              ) : (
                <>
                  <p className="export-ats-block-lead">
                    Tu exportes <strong>sans</strong> le bloc dédié « mots-clés ATS » : c&apos;est un choix tout à fait pertinent.
                  </p>
                  <p className="export-ats-block-muted">
                    Beaucoup de candidats s&apos;en passent : intégrer les mots-clés dans le résumé et les expériences suffit souvent pour les ATS modernes. Le bloc séparé n&apos;est pas obligatoire - c&apos;est une option d&apos;optimisation, pas une condition pour un bon CV.
                  </p>
                </>
              )}
              <div className="export-ats-block-toggle-row">
                <div className="tpl-toggle-row-text">
                  <span className="tpl-toggle-row-title">Inclure le bloc mots-clés ATS dans l&apos;export</span>
                  <span className="tpl-toggle-row-hint">Tu peux changer ici sans aller dans les réglages du modèle</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={exportAtsBlockModalShowMotsCles}
                  className={`tpl-toggle${exportAtsBlockModalShowMotsCles ? ' tpl-toggle--on' : ''}`}
                  onClick={() => setExportAtsBlockModalShowMotsCles((v) => !v)}
                >
                  <span className="tpl-toggle-knob" />
                </button>
              </div>
              <fieldset className="export-ats-block-fieldset">
                <legend className="export-ats-block-legend">Cette fenêtre</legend>
                <label className="export-ats-block-radio">
                  <input
                    type="radio"
                    name="export-ats-reminder"
                    checked={exportAtsBlockReminderMode === 'every'}
                    onChange={() => setExportAtsBlockReminderMode('every')}
                  />
                  <span>Me la montrer à chaque export (recommandé pour bien garder le contrôle)</span>
                </label>
                <label className="export-ats-block-radio">
                  <input
                    type="radio"
                    name="export-ats-reminder"
                    checked={exportAtsBlockReminderMode === 'snooze7'}
                    onChange={() => setExportAtsBlockReminderMode('snooze7')}
                  />
                  <span>Ne plus l&apos;afficher pendant 7 jours après validation</span>
                </label>
              </fieldset>
              <div className="linkedin-sync-actions export-ats-block-actions">
                <Button type="button" variant="primary" onClick={confirmExportAtsBlockModal}>
                  Valider et continuer
                </Button>
                <Button type="button" variant="secondary" onClick={closeExportAtsBlockModal}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}

        {pdfEntrepriseModalOpen && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={closePdfEntrepriseModal} role="dialog" aria-modal="true" aria-labelledby="pdf-entreprise-modal-title">
            <div className="linkedin-sync-modal export-ats-block-modal" onClick={(e) => e.stopPropagation()}>
              <h3 id="pdf-entreprise-modal-title">Nom de l&apos;entreprise</h3>
              <p className="export-ats-block-muted" style={{ marginTop: '0.5rem' }}>
                Pour retrouver cette candidature dans ton suivi, un nom d&apos;entreprise clair aide beaucoup.
                Nous ne sommes pas sûrs de l&apos;avoir bien détecté depuis l&apos;annonce : vérifie ou complète ci-dessous (tu peux aussi laisser vide).
              </p>
              <label className="setup-field" style={{ marginTop: '1rem', display: 'block' }}>
                <span>Entreprise</span>
                <Input
                  type="text"
                  value={pdfEntrepriseModalValue}
                  onChange={(e) => setPdfEntrepriseModalValue(e.target.value)}
                  placeholder="ex. Société recruteuse"
                  autoFocus
                />
              </label>
              <div className="linkedin-sync-actions export-ats-block-actions" style={{ marginTop: '1.25rem' }}>
                <Button type="button" variant="primary" onClick={() => void confirmPdfEntrepriseModal()}>
                  Télécharger le PDF
                </Button>
                <Button type="button" variant="secondary" onClick={closePdfEntrepriseModal}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}

        {atsDisclaimerVisible && (
          <div className="application-detail-overlay linkedin-sync-overlay" onClick={() => { setAtsDisclaimerVisible(false); setPendingPdfAction(null); pendingExportTemplateOptionsRef.current = null; }} role="dialog" aria-modal="true">
            <div className="linkedin-sync-modal ats-disclaimer-modal" onClick={(e) => e.stopPropagation()}>
              <h3>Information importante</h3>
              <p style={{ fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text)' }}>
                Ce CV a été généré et adapté par une intelligence artificielle.
                Bien que l'outil optimise le contenu pour les filtres ATS (Applicant Tracking Systems),
                <strong> nous ne garantissons pas </strong> que le CV passera tous les filtres automatiques
                de tous les recruteurs.
              </p>
              <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--muted)' }}>
                Il est de votre responsabilité de relire et vérifier l'exactitude des informations
                avant tout envoi. AxeL Job ne saurait être tenu responsable d'éventuelles inexactitudes
                ou du résultat de vos candidatures.
              </p>
              <div className="linkedin-sync-actions" style={{ marginTop: '1rem' }}>
                <Button type="button" variant="primary" onClick={() => {
                  setAtsDisclaimerVisible(false);
                  if (pendingPdfAction === 'pdf' || pendingPdfAction === 'docx') {
                    const o = pendingExportTemplateOptionsRef.current;
                    pendingExportTemplateOptionsRef.current = null;
                    doDownloadPdf(o ?? undefined, pendingPdfAction);
                  }
                  setPendingPdfAction(null);
                }}>
                  J'ai compris, télécharger
                </Button>
                <Button type="button" variant="secondary" onClick={() => { setAtsDisclaimerVisible(false); setPendingPdfAction(null); pendingExportTemplateOptionsRef.current = null; }}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
      {mobileViewportTooNarrow && <AppMobileTabbar />}
    </div>
    </Suspense>
  );
}
