import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { apiPost } from '../api';
import { userFacingAuthError } from '../lib/userFacingError.js';
import { analyticsAttrs } from '../lib/analyticsAttrs.js';
import {
  currentLoginRedirectTo,
  emitSignUpOnce,
  emitSignUpStartOnce,
  hydratePlanIntentFromSearch,
} from '../../public/signupAttribution.js';
import { AUTH_PATHS, authModeFromPath } from '../lib/authPaths.js';
import Button from './ui/Button.jsx';
import Input from './ui/Input.jsx';
import PasswordInput from './ui/PasswordInput.jsx';
import { passwordRuleError, PASSWORD_MIN_LENGTH, PASSWORD_RULE_HINT } from '../lib/passwordRule.js';
import '../styles/AuthForm.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function RequiredMark() {
  return (
    <abbr className="auth-required" title="Obligatoire">
      *
    </abbr>
  );
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

function LinkedInIcon({ className }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  );
}

/** Information art. 13 RGPD et condition d'âge, visible avant les trois façons de créer un compte. */
function SignUpNotice() {
  return (
    <p className="auth-legal">
      En créant un compte (e-mail, Google ou LinkedIn), tu confirmes avoir 18 ans ou plus et tu acceptes les{' '}
      <a href="/cgu" target="_blank" rel="noopener noreferrer">CGU</a>. AXEL PROJECT SAS traite tes données pour
      gérer ton compte, adapter ton CV et suivre tes candidatures. Détails et droits dans la{' '}
      <a href="/confidentialite" target="_blank" rel="noopener noreferrer">politique de confidentialité</a>.
    </p>
  );
}

const AUTH_ASIDE_POINTS =['10 adaptations de CV offertes', 'Score ATS sur chaque candidature', 'Sans carte bancaire'];

/** Panneau encre à droite des pages de connexion / inscription (ordre DOM : après le formulaire). */
export function AuthAside() {
  return (
    <aside className="auth-aside" aria-label="Pourquoi AxeL Job">
      <img src="/favicon.svg" alt="" width="96" height="96" className="auth-aside-mascot" />
      <h2 className="auth-aside-title">
        Ton CV, <em>adapté</em> à chaque offre.
      </h2>
      <p className="auth-aside-text">Colle l&apos;annonce, AxeL Job réécrit ton CV avec les bons mots-clés et suit tes candidatures.</p>
      <ul className="auth-aside-list">
        {AUTH_ASIDE_POINTS.map((point) => (
          <li key={point}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
            {point}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/**
 * Mise en page 2 colonnes (formulaire crème | panneau encre).
 * À poser autour de la carte `.login-screen-card.auth-layout-card` :
 *   <AuthLayout><div className="login-screen-card auth-layout-card">…</div></AuthLayout>
 */
export function AuthLayout({ children }) {
  return (
    <div className="auth-layout">
      <div className="auth-layout-main">{children}</div>
      <AuthAside />
    </div>
  );
}

export default function AuthForm({ onSuccess, linkedInOnly = false }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mode = authModeFromPath(pathname) || 'signin';
  const isSignUp = mode === 'signup';
  const resetMode = mode === 'reset';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [linkedInLoading, setLinkedInLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showAlreadyHadAccountPopup, setShowAlreadyHadAccountPopup] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    setError('');
    setMessage('');
    setPasswordConfirm('');
    setSubmitAttempted(false);
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    hydratePlanIntentFromSearch(window.location.search);
    emitSignUpStartOnce('form');
    const onConsent = (ev) => {
      if (ev && ev.detail && ev.detail.analytics) emitSignUpStartOnce('form');
    };
    window.addEventListener('axel_consent_update', onConsent);
    return () => window.removeEventListener('axel_consent_update', onConsent);
  }, []);

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: currentLoginRedirectTo(),
        },
      });
      if (err) throw err;
    } catch (err) {
      setError(userFacingAuthError(err) || 'Connexion Google impossible.');
      setGoogleLoading(false);
    }
  };

  const handleLinkedIn = async () => {
    setError('');
    setLinkedInLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'linkedin_oidc',
        options: {
          redirectTo: currentLoginRedirectTo(),
        },
      });
      if (err) throw err;
    } catch (err) {
      setError(userFacingAuthError(err) || 'Connexion LinkedIn impossible.');
      setLinkedInLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!email.trim()) {
      setError('Entre ton email pour réinitialiser le mot de passe.');
      return;
    }
    if (!EMAIL_RE.test(email.trim())) return;
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: currentLoginRedirectTo(),
      });
      if (err) throw err;
      setMessage('Email de réinitialisation envoyé. Vérifie ta boîte mail.');
    } catch (err) {
      setError(userFacingAuthError(err) || 'Impossible d\'envoyer l\'email.');
    } finally {
      setLoading(false);
    }
  };

  const SAME_ACCOUNT_MESSAGE = 'Un compte existe déjà avec cette adresse (Google ou LinkedIn). On t’a envoyé un email pour créer un mot de passe. Ensuite, les deux méthodes ouvrent le même compte.';
  const ALREADY_SENT_MESSAGE = 'Un compte existe déjà avec cette adresse (Google ou LinkedIn). Le lien pour créer ton mot de passe a déjà été envoyé : vérifie ta boîte mail.';

  const offerPasswordForSocialAccount = async () => {
    try {
      const result = await apiPost('/api/auth/password-setup', { email: email.trim() });
      if (!result?.sent) return false;
      if (result.channel === 'already') {
        setMessage(ALREADY_SENT_MESSAGE);
        setError('');
        return true;
      }
      if (result.channel === 'supabase') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: currentLoginRedirectTo(),
        });
        if (resetErr) return false;
      }
      setMessage(SAME_ACCOUNT_MESSAGE);
      setError('');
      return true;
    } catch {
      return false;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setError('');
    setMessage('');
    if (resetMode) return handleResetPassword(e);
    if (!email.trim() || !password) {
      setError('Email et mot de passe requis.');
      return;
    }
    // La règle ne vaut qu'à l'inscription : un ancien mot de passe court doit encore permettre de se connecter.
    if (!EMAIL_RE.test(email.trim()) || (isSignUp && (passwordRuleError(password) || password !== passwordConfirm))) {
      return;
    }
    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        const alreadyRegistered =
          (err && (err.message || '').toLowerCase().includes('already registered')) ||
          (!err && data?.user && (!data.user.identities || data.user.identities.length === 0));
        if (alreadyRegistered) {
          const { error: signInErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
          if (!signInErr) {
            setShowAlreadyHadAccountPopup(true);
          } else if (await offerPasswordForSocialAccount()) {
            navigate(AUTH_PATHS.signin);
          } else {
            navigate(AUTH_PATHS.signin);
            setError('Vous avez déjà un compte mais le mot de passe saisi est incorrect.');
          }
          setLoading(false);
          return;
        }
        if (err) throw err;
        emitSignUpOnce('email');
        setMessage('Compte créé. Un email de confirmation a été envoyé - clique sur le lien pour activer ton compte.');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) {
          if (await offerPasswordForSocialAccount()) {
            setLoading(false);
            return;
          }
          const raw = (err.message || '').toLowerCase();
          if (raw.includes('invalid login') || raw.includes('invalid credentials')) {
            setError('E-mail ou mot de passe incorrect.');
            setLoading(false);
            return;
          }
          throw err;
        }
        onSuccess?.();
      }
    } catch (err) {
      setError(userFacingAuthError(err) || 'Erreur connexion.');
    } finally {
      setLoading(false);
    }
  };

  const emailInvalid = email.trim().length > 0 && !EMAIL_RE.test(email.trim());
  const passwordRuleMessage = isSignUp && (password.length > 0 || submitAttempted) ? passwordRuleError(password) : '';
  const passwordMismatch = isSignUp && password !== passwordConfirm && (passwordConfirm.length > 0 || submitAttempted);

  if (linkedInOnly) {
    return (
      <div className="auth-form auth-form-linkedin-only">
        <button
          type="button"
          className="auth-linkedin-btn"
          onClick={handleLinkedIn}
          disabled={linkedInLoading}
          {...analyticsAttrs('login-cta-linkedin', 'login', 'secondary', 'cta')}
        >
          <LinkedInIcon />
          <span>{linkedInLoading ? 'Redirection…' : 'Continuer avec LinkedIn'}</span>
        </button>
        {error && <div className="auth-error">{error}</div>}
      </div>
    );
  }

  return (
    <>
      {showAlreadyHadAccountPopup && (
        <div className="auth-popup-overlay" role="dialog" aria-modal="true" aria-labelledby="auth-popup-title">
          <div className="auth-popup">
            <h2 id="auth-popup-title" className="auth-popup-title">Vous aviez déjà un compte</h2>
            <p className="auth-popup-message">Nous vous avons connecté(e).</p>
            <Button type="button" variant="primary" className="auth-popup-ok" onClick={() => { setShowAlreadyHadAccountPopup(false); onSuccess?.(); }}>
              OK
            </Button>
          </div>
        </div>
      )}
    <form className="auth-form" noValidate onSubmit={handleSubmit}>
      {!resetMode && (
        <>
      <button
        type="button"
        className="auth-google-btn"
        onClick={handleGoogle}
        disabled={googleLoading}
        {...analyticsAttrs('login-cta-google', 'login', 'secondary', 'cta')}
      >
        <GoogleIcon />
        <span>{googleLoading ? 'Redirection…' : 'Continuer avec Google'}</span>
      </button>
      <button
        type="button"
        className="auth-linkedin-btn"
        onClick={handleLinkedIn}
        disabled={linkedInLoading}
        {...analyticsAttrs('login-cta-linkedin', 'login', 'secondary', 'cta')}
      >
        <LinkedInIcon />
        <span>{linkedInLoading ? 'Redirection…' : 'Continuer avec LinkedIn'}</span>
      </button>
      <span className="auth-divider">ou</span>
        </>
      )}
      <div className="auth-field">
        <label className="auth-field-label" htmlFor="auth-email">
          Email
          <RequiredMark />
        </label>
        <Input
          type="email"
          id="auth-email"
          placeholder="toi@email.fr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="auth-input"
          autoComplete="email"
          required
          invalid={emailInvalid}
          aria-describedby={emailInvalid ? 'auth-email-error' : undefined}
          {...analyticsAttrs('login-input-email', 'login', 'tertiary', 'input')}
        />
        {emailInvalid && (
          <p className="ds-field-error" id="auth-email-error" role="alert">Adresse e-mail invalide.</p>
        )}
      </div>
      {!resetMode && (
        <>
        <div className="auth-field">
          <label className="auth-field-label" htmlFor="auth-password">
            Mot de passe
            <RequiredMark />
          </label>
          <PasswordInput
            id="auth-password"
            placeholder={isSignUp ? `${PASSWORD_MIN_LENGTH} caractères minimum` : 'Ton mot de passe'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="auth-input"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            required
            minLength={isSignUp ? PASSWORD_MIN_LENGTH : undefined}
            invalid={Boolean(passwordRuleMessage)}
            aria-describedby={isSignUp ? 'auth-password-rule' : undefined}
          />
          {isSignUp && (
            <p
              className={passwordRuleMessage ? 'ds-field-error' : 'auth-field-hint'}
              id="auth-password-rule"
              aria-live="polite"
            >
              {passwordRuleMessage || PASSWORD_RULE_HINT}
            </p>
          )}
        </div>
        {isSignUp && (
          <div className="auth-field">
            <label className="auth-field-label" htmlFor="auth-password-confirm">
              Confirmer le mot de passe
              <RequiredMark />
            </label>
            <PasswordInput
              id="auth-password-confirm"
              placeholder="Le même mot de passe"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="auth-input"
              autoComplete="new-password"
              required
              invalid={passwordMismatch}
              aria-describedby={passwordMismatch ? 'auth-password-confirm-error' : undefined}
            />
            {passwordMismatch && (
              <p className="ds-field-error" id="auth-password-confirm-error" role="alert">Doit être identique au mot de passe.</p>
            )}
          </div>
        )}
        </>
      )}
      {error && <div className="auth-error">{error}</div>}
      {message && <div className="auth-message">{message}</div>}
      <Button type="submit" variant="primary" size="lg" className="auth-submit" disabled={loading} loading={loading} {...analyticsAttrs('login-cta-submit', 'login', 'primary', 'cta')}>
        {loading ? '…' : resetMode ? 'Envoyer le lien' : isSignUp ? 'Créer un compte' : 'Se connecter'}
      </Button>
      {/* Aussi en connexion : Google et LinkedIn y créent un compte s'il n'existe pas (AXE-1543). */}
      {!resetMode && <SignUpNotice />}
      {!resetMode && !isSignUp && (
        <button type="button" className="auth-toggle" onClick={() => navigate(AUTH_PATHS.reset)} {...analyticsAttrs('login-link-forgot', 'login', 'tertiary', 'nav')}>
          Mot de passe oublié ?
        </button>
      )}
      <button type="button" className="auth-toggle" onClick={() => navigate(resetMode || isSignUp ? AUTH_PATHS.signin : AUTH_PATHS.signup)} {...analyticsAttrs('login-link-toggle', 'login', 'tertiary', 'nav')}>
        {resetMode ? '← Retour à la connexion' : isSignUp ? 'Déjà un compte ? Se connecter' : 'Pas de compte ? Créer un compte'}
      </button>
    </form>
    </>
  );
}
