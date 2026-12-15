import { useEffect } from 'react';
import { CONTACT_EMAIL } from '../constants';
import ContentScrollToTop from './ContentScrollToTop';
import { ContentHeader, ContentFooter } from './ContentChrome.jsx';

const SITE_NAME = 'AxeL Job';
const SITE_URL = 'https://job.axelproject.fr';
const COMPANY_NAME = 'Axel Project';
const HOSTING = 'DigitalOcean, LLC - 101 Avenue of the Americas, New York, NY 10013, États-Unis';

function MentionsLegales() {
  return (
    <>
      <h1>Mentions légales</h1>

      <h2>Éditeur du site</h2>
      <p>
        Le site <strong>{SITE_URL}</strong> est édité par <strong>{COMPANY_NAME}</strong>.
      </p>
      <p>Contact : <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>

      <h2>Hébergement</h2>
      <p>{HOSTING}</p>

      <h2>Propriété intellectuelle</h2>
      <p>
        L'ensemble des contenus (textes, images, logos, logiciels) présents sur le site {SITE_NAME} sont protégés
        par le droit de la propriété intellectuelle. Toute reproduction, même partielle, est interdite
        sans autorisation préalable.
      </p>

      <h2>Responsabilité</h2>
      <p>
        {COMPANY_NAME} s'efforce de fournir des informations exactes et à jour. Toutefois, aucune garantie
        n'est donnée quant à l'exactitude ou l'exhaustivité des informations diffusées.
        L'utilisation du service se fait sous la responsabilité de l'utilisateur.
      </p>

      <h2>Cookies</h2>
      <p>
        Le site utilise des cookies strictement nécessaires au fonctionnement du service
        (authentification, préférences, sécurité). D’autres traceurs (mesure d’audience via Google Tag
        Manager / Google Analytics, éventuellement publicité) ne sont déposés qu’avec votre consentement,
        géré depuis la bannière « Cookies » ou le lien « Paramètres cookies ».
      </p>
    </>
  );
}

function PolitiqueConfidentialite() {
  return (
    <>
      <h1>Politique de confidentialité</h1>
      <p><em>Dernière mise à jour : août 2026</em></p>

      <h2>1. Responsable du traitement</h2>
      <p>
        Le responsable du traitement des données est <strong>{COMPANY_NAME}</strong>,
        joignable à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>2. Données collectées</h2>
      <p>Nous collectons les données suivantes :</p>
      <ul>
        <li><strong>Données de compte :</strong> adresse e-mail, nom (optionnel), fournies lors de l'inscription via Supabase Auth.</li>
        <li><strong>Données de profil / CV :</strong> informations professionnelles saisies ou importées (expériences, formations, compétences, coordonnées).</li>
        <li><strong>Données de candidatures :</strong> offres d'emploi enregistrées, statuts, documents générés.</li>
        <li><strong>Données de paiement :</strong> gérées exclusivement par Stripe. Nous ne stockons aucun numéro de carte bancaire.</li>
        <li><strong>Données techniques :</strong> logs de connexion, adresse IP (pour la sécurité et le rate-limiting).</li>
      </ul>

      <h2>3. Finalités du traitement</h2>
      <ul>
        <li>Fournir le service de génération et d'adaptation de CV par IA.</li>
        <li>Gérer votre compte utilisateur et vos abonnements.</li>
        <li>Améliorer le service (métriques anonymisées).</li>
        <li>Assurer la sécurité du service, y compris le diagnostic des erreurs techniques (Sentry, intérêt légitime).</li>
      </ul>

      <h2>4. Base légale</h2>
      <p>
        Le traitement est fondé sur l'exécution du contrat (fourniture du service), le consentement
        de l'utilisateur lors de l'inscription, et l'intérêt légitime pour la sécurité du service
        (diagnostic des erreurs techniques via Sentry).
      </p>

      <h2>5. Partage des données</h2>
      <p>Vos données personnelles ne sont jamais vendues. Elles peuvent être partagées avec :</p>
      <ul>
        <li><strong>Supabase</strong> (hébergement de la base de données et authentification)</li>
        <li><strong>Stripe</strong> (traitement des paiements)</li>
        <li><strong>Google Gemini</strong> (traitement IA - les données envoyées sont limitées au contenu du CV et de l'offre)</li>
        <li><strong>DigitalOcean</strong> (hébergement du serveur)</li>
        <li>
          <strong>Google Ireland Limited</strong> (Google Tag Manager, Google Analytics - mesure d’audience
          et, le cas échéant, publicité ; uniquement si vous y consentez via la bannière cookies)
        </li>
        <li>
          <strong>Functional Software, Inc. (Sentry)</strong> — diagnostic des erreurs techniques
          (stack traces, tags d’environnement et de version, identifiant technique de compte sans e-mail,
          type d’abonnement gratuit/pro). Hors bandeau cookies (intérêt légitime).
          Aucun contenu de CV ni d’annonce n’est envoyé.
        </li>
      </ul>

      <h2>6. Durée de conservation</h2>
      <p>
        Les données sont conservées tant que votre compte est actif. Après suppression du compte,
        les données sont effacées sous 30 jours. Les logs techniques sont conservés 12 mois maximum.
      </p>

      <h2>7. Vos droits (RGPD)</h2>
      <p>Conformément au Règlement Général sur la Protection des Données, vous disposez des droits suivants :</p>
      <ul>
        <li>Droit d'accès à vos données</li>
        <li>Droit de rectification</li>
        <li>Droit à l'effacement (« droit à l'oubli »)</li>
        <li>Droit à la portabilité</li>
        <li>Droit d'opposition</li>
        <li>Droit de retirer votre consentement</li>
      </ul>
      <p>
        Pour exercer ces droits, contactez-nous à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        Nous répondons sous 30 jours.
      </p>

      <h2>8. Cookies et traceurs</h2>
      <p>
        Des cookies et technologies similaires peuvent être utilisés : certains sont strictement nécessaires
        au service (connexion, session, préférences, sécurité) et ne requièrent pas de consentement au sens
        de la directive ePrivacy telle qu’interprétée par la CNIL pour les cookies exemptés.
      </p>
      <p>
        Les traceurs liés à la mesure d’audience (Google Tag Manager, Google Analytics) et, le cas échéant,
        à la publicité, ne sont activés qu’après votre accord, via le bandeau de consentement ou le lien
        « Paramètres cookies ». Vous pouvez retirer ou modifier votre consentement à tout moment ; les choix
        sont mémorisés localement sur votre navigateur (localStorage).
      </p>
      <p>
        Le diagnostic d’erreurs (Sentry) n’est pas un traceur de mesure d’audience et n’est pas soumis
        à ce bandeau. Le Session Replay Sentry n’est pas activé.
      </p>

      <h2>9. Sécurité</h2>
      <p>
        Nous mettons en œuvre des mesures techniques et organisationnelles pour protéger vos données :
        chiffrement HTTPS, tokens JWT, mots de passe hashés, accès restreint aux bases de données
        (Row Level Security), rate-limiting.
      </p>

      <h2>10. Réclamation</h2>
      <p>
        Si vous estimez que le traitement de vos données n'est pas conforme, vous pouvez introduire
        une réclamation auprès de la CNIL (<a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">www.cnil.fr</a>).
      </p>
    </>
  );
}

const PAGES = {
  'mentions-legales': MentionsLegales,
  'confidentialite': PolitiqueConfidentialite,
};

export default function LegalPages({ page }) {
  // Une seule source des CGU : public/cgu.html, dont la date est la version acceptée (AXE-1636).
  // Lien interne vers /cgu : rechargement complet, le serveur sert la page statique.
  useEffect(() => {
    if (page === 'cgu') window.location.replace('/cgu');
  }, [page]);
  const PageComponent = PAGES[page];
  if (!PageComponent) return null;

  return (
    <div className="legal-page">
      <ContentHeader />
      <main className="legal-container legal-content">
        <PageComponent />
      </main>
      <ContentFooter />
      <ContentScrollToTop />
    </div>
  );
}
