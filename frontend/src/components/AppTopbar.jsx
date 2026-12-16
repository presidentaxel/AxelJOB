import { useState, useRef, useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { HiDocumentText, HiClipboardDocumentList, HiPencilSquare, HiUserCircle } from 'react-icons/hi2';
import { analyticsAttrs } from '../lib/analyticsAttrs.js';
import { APP_ROUTES } from '../lib/appRoutes.js';
import { useIsMobileViewport } from '../lib/useIsMobileViewport.js';

/**
 * Barre de navigation workspace /app/* (séparée du shell pour lisibilité d’App.jsx).
 */
export default function AppTopbar({
  session,
  usage,
  checkoutLoading,
  onUpgradeClick,
  onProBadgeClick,
  onSignOutClick,
  onCookieSettingsClick,
}) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountWrapRef = useRef(null);
  const isMobile = useIsMobileViewport();

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onDocMouseDown = (e) => {
      if (accountWrapRef.current && !accountWrapRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountMenuOpen]);

  // Téléphone (AXE-1302) : logo + compteur ; les écrans passent par les onglets du bas (AppMobileTabbar).
  if (isMobile) {
    return (
      <header className="topbar topbar--mobile">
        <div className="topbar-left">
          <img src="/favicon.svg" alt="AxeL Job" className="topbar-logo" />
        </div>
        <div className="topbar-right">
          {session && usage && usage.plan === 'pro' && (
            <button type="button" className="topbar-pro-badge" onClick={onProBadgeClick} {...analyticsAttrs('app-nav-cta-pro-mobile', 'nav', 'secondary', 'cta')}>
              Pro
            </button>
          )}
          {session && usage && usage.plan !== 'pro' && <AdaptationsCounter usage={usage} />}
        </div>
      </header>
    );
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <img src="/favicon.svg" alt="AxeL Job" className="topbar-logo" />
        <span className="topbar-brand">AxeL Job</span>
      </div>
      <nav className="topbar-nav">
        <NavLink to="/app/cv" className={({ isActive }) => `topbar-link ${isActive ? 'active' : ''}`} {...analyticsAttrs('app-nav-link-cv', 'nav', 'tertiary', 'nav')}>
          <HiDocumentText size={18} />
          <span>Adapter<span className="topbar-link-long"> mon CV</span></span>
        </NavLink>
        <NavLink to={APP_ROUTES.candidatures} className={({ isActive }) => `topbar-link ${isActive ? 'active' : ''}`} {...analyticsAttrs('app-nav-link-candidatures', 'nav', 'tertiary', 'nav')}>
          <HiClipboardDocumentList size={18} />
          <span>Candidatures</span>
        </NavLink>
        <NavLink to="/app/profil" className={({ isActive }) => `topbar-link ${isActive ? 'active' : ''}`} {...analyticsAttrs('app-nav-link-profil', 'nav', 'tertiary', 'nav')}>
          <HiPencilSquare size={18} />
          <span>Profil</span>
        </NavLink>
      </nav>
      <div className="topbar-right">
        {session && usage && usage.plan !== 'pro' && (
          <button type="button" className="topbar-upgrade-btn" onClick={onUpgradeClick} disabled={checkoutLoading} {...analyticsAttrs('app-nav-cta-upgrade', 'nav', 'primary', 'cta')}>
            {checkoutLoading ? '…' : 'Passer Pro'}
          </button>
        )}
        {session && usage && usage.plan === 'pro' && (
          <button type="button" className="topbar-pro-badge" onClick={onProBadgeClick} {...analyticsAttrs('app-nav-cta-pro', 'nav', 'secondary', 'cta')}>
            Pro
          </button>
        )}
        {session && (
          <div className="topbar-account-wrap" ref={accountWrapRef}>
            <button
              type="button"
              className="topbar-user-btn"
              onClick={() => setAccountMenuOpen((o) => !o)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-controls="topbar-account-menu"
              title="Compte : paramètres, support, déconnexion"
              {...analyticsAttrs('app-nav-cta-account', 'account', 'tertiary', 'cta')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/></svg>
            </button>
            {accountMenuOpen && (
              <div id="topbar-account-menu" className="topbar-account-menu" role="menu" aria-label="Compte">
                {/* AXE-1019 : accès à la page Compte (onglets Paramètres / Support). */}
                <Link
                  to={APP_ROUTES.compteParametres}
                  className="topbar-account-menu-item"
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  {...analyticsAttrs('app-nav-cta-settings', 'account', 'tertiary', 'cta')}
                >
                  Paramètres
                </Link>
                <Link
                  to={APP_ROUTES.compteSupport}
                  className="topbar-account-menu-item"
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  {...analyticsAttrs('app-nav-cta-support', 'account', 'tertiary', 'cta')}
                >
                  Support
                </Link>
                {usage?.is_support && (
                  <Link
                    to={APP_ROUTES.monitoring}
                    className="topbar-account-menu-item"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    {...analyticsAttrs('app-nav-link-monitoring', 'account', 'tertiary', 'nav')}
                  >
                    Monitoring
                  </Link>
                )}
                {usage?.is_support && (
                  <Link
                    to={APP_ROUTES.parcours}
                    className="topbar-account-menu-item"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    {...analyticsAttrs('app-nav-link-parcours', 'account', 'tertiary', 'nav')}
                  >
                    Parcours clients
                  </Link>
                )}
                {/* Le code se saisit dans Paramètres > Compte : un menu sert à choisir, pas à remplir (AXE-1565). */}
                <Link
                  to={`${APP_ROUTES.compteParametres}#settings-account`}
                  className="topbar-account-menu-item"
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  {...analyticsAttrs('app-nav-link-promo', 'account', 'tertiary', 'nav')}
                >
                  J&apos;ai un code partenaire
                </Link>
                <div className="topbar-account-menu-sep" role="separator" />
                <button
                  type="button"
                  className="topbar-account-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onCookieSettingsClick?.();
                  }}
                  {...analyticsAttrs('app-nav-cta-cookies', 'account', 'tertiary', 'cta')}
                >
                  Paramètres cookies
                </button>
                <div className="topbar-account-menu-sep" role="separator" />
                <button
                  type="button"
                  className="topbar-account-menu-item topbar-account-menu-item--danger"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignOutClick();
                  }}
                  {...analyticsAttrs('app-nav-cta-signout', 'account', 'tertiary', 'cta')}
                >
                  Déconnexion
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

function AdaptationsCounter({ usage }) {
  const rem = Math.max(0, usage.adaptations_quota_remaining ?? (usage.adaptations_limit - usage.adaptations_used));
  if (!Number.isFinite(rem)) return null;
  const s = rem > 1 ? 's' : '';
  return (
    <span className="topbar-usage-count" title={`${rem} adaptation${s} gratuite${s} restante${s}`}>
      {rem} restante{s}
    </span>
  );
}

const TABS = [
  { to: APP_ROUTES.cv, label: 'Adapter', Icon: HiDocumentText, id: 'cv' },
  { to: APP_ROUTES.candidatures, label: 'Candidatures', Icon: HiClipboardDocumentList, id: 'candidatures' },
  { to: APP_ROUTES.profil, label: 'Profil', Icon: HiPencilSquare, id: 'profil' },
  { to: APP_ROUTES.compte, label: 'Compte', Icon: HiUserCircle, id: 'compte' },
];

/** Onglets du bas sur téléphone (AXE-1302) : un geste vers chaque écran principal. */
export function AppMobileTabbar() {
  return (
    <nav className="app-tabbar" aria-label="Navigation principale">
      {TABS.map(({ to, label, Icon, id }) => (
        <NavLink
          key={id}
          to={to}
          className={({ isActive }) => `app-tabbar-link${isActive ? ' active' : ''}`}
          {...analyticsAttrs(`app-tabbar-link-${id}`, 'nav', 'tertiary', 'nav')}
        >
          <Icon size={22} aria-hidden />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
