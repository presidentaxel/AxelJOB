import { useEffect, useRef, useState } from 'react';
import { HiCheck, HiXMark } from 'react-icons/hi2';
import Button from './ui/Button.jsx';
import { analyticsAttrs } from '../lib/analyticsAttrs.js';
import './UpgradeScreen.css';

/** Limites réelles du plan gratuit (backend/main.py : FREE_*_LIMIT, MAX_REGENERATIONS_PER_OFFER). */
const COMPARISON = [
  ['Adaptations de CV par l’IA', '10', 'Illimitées'],
  ['Relances d’un CV pour une même offre', '3 par offre', 'Illimitées'],
  ['Candidatures actives suivies', '10', 'Illimitées'],
  ['Lettre de motivation par l’IA', 'Non', 'Oui'],
  ['Export PDF et Word', 'Oui', 'Oui'],
  ['Tous les modèles de CV', 'Oui', 'Oui'],
];

const FEATURES = [
  'Un CV adapté à chaque offre, sans limite',
  'Relance ton CV autant de fois que tu veux',
  'Suis toutes tes candidatures au même endroit',
  'Une lettre de motivation ciblée pour chaque offre',
  'Support prioritaire',
];

/**
 * Preuves sociales : bloc masqué tant que Louis n'a pas fourni de vrais chiffres ou témoignages.
 * Format attendu : [{ value: '…', label: '…' }]. Ne rien inventer.
 */
const SOCIAL_PROOF = [];

const FAQ = [
  ['Puis-je être remboursé ?', 'Oui, pendant 14 jours après ta souscription : tu peux renoncer au contrat depuis Paramètres > Compte. On te rembourse le montant payé moins les jours déjà utilisés. Après 14 jours, la résiliation ne déclenche pas de remboursement : tu gardes Pro jusqu’à la fin de la période déjà payée.'],
  ['Comment résilier ?', 'À tout moment, depuis Compte > Paramètres > Gérer l’abonnement. La résiliation prend effet à la fin de la période en cours, sans autre prélèvement ensuite.'],
  ['Et si j’oublie de résilier ?', 'Si tu n’utilises plus AxeL Job pendant un mois, on t’envoie un e-mail pour te rappeler que ton abonnement est toujours actif. Ce mail ne résilie rien : c’est à toi de le faire.'],
  ['Puis-je changer de formule ?', 'Oui, depuis Gérer l’abonnement, si le changement y est proposé. Sinon, écris au support et on s’en occupe.'],
  ['Que se passe-t-il si je repasse en gratuit ?', 'Tes CV, candidatures et lettres déjà créés restent dans ton compte. Les limites du plan gratuit s’appliquent de nouveau à ce que tu fais ensuite.'],
];

/** Même texte que backend/services/withdrawal.py (IMMEDIATE_START_TEXT, AXE-1634). */
const IMMEDIATE_START_TEXT = 'Je demande à commencer tout de suite. Si je me rétracte dans les 14 jours, je paierai les jours utilisés.';

/**
 * Écran plein écran « Passer en Pro » (AXE-1509).
 * `onCheckout(period, immediateStart)` : 'monthly' | 'quarterly'. Le trimestriel n'apparaît que si le backend l'annonce.
 * Paiement seulement si la case « commencer tout de suite » est cochée (AXE-1634, art. L221-25).
 */
export default function UpgradeScreen({ open, onClose, onCheckout, checkoutLoading = false, quarterlyAvailable = false }) {
  const closeRef = useRef(null);
  const consentRef = useRef(null);
  const [immediateStart, setImmediateStart] = useState(false);
  const [consentMissing, setConsentMissing] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setImmediateStart(false);
    setConsentMissing(false);
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const checkout = (period) => {
    if (!immediateStart) {
      setConsentMissing(true);
      consentRef.current?.focus();
      return;
    }
    onCheckout(period, true);
  };

  return (
    <div className="upgrade-screen" role="dialog" aria-modal="true" aria-labelledby="upgrade-screen-title">
      <div className="upgrade-screen-bar">
        <span className="upgrade-screen-badge">Pro</span>
        <button ref={closeRef} type="button" className="upgrade-screen-close" onClick={onClose} aria-label="Fermer">
          <HiXMark size={24} aria-hidden="true" />
        </button>
      </div>
      <div className="upgrade-screen-body">
        <header className="upgrade-screen-hero">
          <h2 id="upgrade-screen-title">Décroche plus d’entretiens avec un CV adapté à chaque offre</h2>
          <p>Adapte ton CV et ta lettre à chaque annonce, sans compter, et suis toutes tes candidatures.</p>
        </header>

        <section className="upgrade-screen-prices" aria-label="Formules">
          {quarterlyAvailable && (
            <div className="upgrade-price upgrade-price--best">
              <span className="upgrade-price-tag">-17 %</span>
              <h3>Trimestriel</h3>
              <p className="upgrade-price-amount">25 € <span>/ 3 mois</span></p>
              <p className="upgrade-price-note">soit 8,33 €/mois au lieu de 10 €</p>
              <Button variant="primary" fullWidth onClick={() => checkout('quarterly')} disabled={checkoutLoading} loading={checkoutLoading} {...analyticsAttrs('upgrade-screen-cta-quarterly', 'upgrade', 'primary', 'cta')}>
                Trimestriel - 25 € / 3 mois
              </Button>
            </div>
          )}
          <div className={`upgrade-price${quarterlyAvailable ? '' : ' upgrade-price--best'}`}>
            <h3>Mensuel</h3>
            <p className="upgrade-price-amount">10 € <span>/ mois</span></p>
            <p className="upgrade-price-note">Sans engagement, résiliable à tout moment</p>
            <Button variant={quarterlyAvailable ? 'secondary' : 'primary'} fullWidth onClick={() => checkout('monthly')} disabled={checkoutLoading} loading={checkoutLoading} {...analyticsAttrs('upgrade-screen-cta-monthly', 'upgrade', quarterlyAvailable ? 'secondary' : 'primary', 'cta')}>
              Mensuel - 10 €/mois
            </Button>
          </div>
          <p className="upgrade-screen-secure">Paiement sécurisé par Stripe. Tu peux résilier quand tu veux.</p>
        </section>

        <section aria-labelledby="upgrade-features-title">
          <h3 id="upgrade-features-title">Avec Pro</h3>
          <ul className="upgrade-features">
            {FEATURES.map((f) => (
              <li key={f}><HiCheck size={18} aria-hidden="true" />{f}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="upgrade-compare-title">
          <h3 id="upgrade-compare-title">Gratuit ou Pro</h3>
          <table className="upgrade-compare">
            <thead>
              <tr><td aria-hidden="true" /><th scope="col">Gratuit</th><th scope="col">Pro</th></tr>
            </thead>
            <tbody>
              {COMPARISON.map(([label, free, pro]) => (
                <tr key={label}><th scope="row">{label}</th><td>{free}</td><td>{pro}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        {SOCIAL_PROOF.length > 0 && (
          <section className="upgrade-proof" aria-label="Ils utilisent AxeL Job">
            {SOCIAL_PROOF.map((p) => (
              <p key={p.label}><strong>{p.value}</strong> {p.label}</p>
            ))}
          </section>
        )}

        <section aria-labelledby="upgrade-faq-title">
          <h3 id="upgrade-faq-title">Questions fréquentes</h3>
          <div className="upgrade-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
      {/* Bouton toujours visible, même tout en bas de l'écran : la formule mise en avant. */}
      <div className="upgrade-screen-sticky">
        <label className="upgrade-screen-consent">
          <input
            ref={consentRef}
            type="checkbox"
            checked={immediateStart}
            onChange={(e) => { setImmediateStart(e.target.checked); setConsentMissing(false); }}
            aria-describedby={consentMissing ? 'upgrade-consent-error' : undefined}
            aria-invalid={consentMissing || undefined}
          />
          <span>{IMMEDIATE_START_TEXT}</span>
        </label>
        {consentMissing && (
          <p id="upgrade-consent-error" className="upgrade-screen-consent-error" role="alert">
            Coche cette case pour payer.
          </p>
        )}
        <Button
          variant="primary"
          fullWidth
          onClick={() => checkout(quarterlyAvailable ? 'quarterly' : 'monthly')}
          disabled={checkoutLoading}
          loading={checkoutLoading}
          {...analyticsAttrs(quarterlyAvailable ? 'upgrade-screen-sticky-quarterly' : 'upgrade-screen-sticky-monthly', 'upgrade', 'primary', 'cta')}
        >
          {quarterlyAvailable ? 'Passer Pro - 25 € / 3 mois' : 'Passer Pro - 10 €/mois'}
        </Button>
        {/* Nouvel onglet : l'écran Pro reste ouvert. */}
        <p className="upgrade-screen-legal">
          En t’abonnant, tu acceptes les{' '}
          <a href="/cgu" target="_blank" rel="noopener noreferrer">conditions d’utilisation</a>
          {' '}et la{' '}
          <a href="/confidentialite" target="_blank" rel="noopener noreferrer">politique de confidentialité</a>.
          {' '}<a href="/mentions-legales" target="_blank" rel="noopener noreferrer">Mentions légales</a>
        </p>
      </div>
    </div>
  );
}
