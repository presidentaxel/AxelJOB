import { ARTICLE_SOURCE_URLS as U } from '../content/articleSources.js';
import ContentScrollToTop from './ContentScrollToTop';
import { landingText } from '../content/landingCopy.js';
import { ContentHeader, ContentHeroTitle, ContentUpdated, ContentToc, ContentCta, ContentFooter } from './ContentChrome.jsx';

function Out({ href, children }) {
  return (
    <a href={href} className="content-source" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function IconFunnel() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h16v2.5l-6 7v6l-4 2v-8l-6-7V4z" />
    </svg>
  );
}

function IconAlert() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="m15 9-6 6" />
      <path d="m9 9 6 6" />
    </svg>
  );
}

function IconChecklist() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

function IconSparkles() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    </svg>
  );
}

function VisualAtsFlow() {
  return (
    <svg viewBox="0 0 280 160" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="20" y="20" width="70" height="44" rx="8" fill="var(--ds-color-accent-brand)" fillOpacity="0.15" stroke="var(--ds-color-accent-brand)" strokeWidth="2" />
      <text x="55" y="47" textAnchor="middle" fill="var(--ds-color-text-link)" fontSize="11" fontWeight="600">CV envoyé</text>
      <path d="M90 42 L120 42 L120 80 L150 80" stroke="var(--ds-color-accent-brand)" strokeWidth="2" strokeDasharray="4 3" fill="none" />
      <rect x="130" y="58" width="80" height="44" rx="8" fill="var(--ds-color-accent-brand)" fillOpacity="0.2" stroke="var(--ds-color-accent-brand)" strokeWidth="2" />
      <text x="170" y="85" textAnchor="middle" fill="var(--ds-color-text-link)" fontSize="11" fontWeight="600">ATS trie</text>
      <path d="M210 80 L240 80 L240 118 L260 118" stroke="var(--ds-color-accent-brand)" strokeWidth="2" strokeDasharray="4 3" fill="none" />
      <rect x="200" y="104" width="70" height="44" rx="8" fill="var(--ds-color-feedback-success)" fillOpacity="0.2" stroke="var(--ds-color-feedback-success)" strokeWidth="2" />
      <text x="235" y="131" textAnchor="middle" fill="var(--ds-color-feedback-success)" fontSize="10" fontWeight="600">Entretien</text>
    </svg>
  );
}

const TOC_ITEMS = [{ id: 'ats-definition', label: "L'ATS, c'est quoi\u00a0?" }, { id: 'ats-role', label: "Ce que l'ATS fait vraiment (et ce qu'il ne fait pas)" }, { id: 'ats-parsing', label: "Pourquoi certains CV passent mieux que d'autres" }, { id: 'ats-pour-toi', label: "Ce que ça change pour toi" }, { id: 'ats-axel', label: "Comment AxeL Job t'aide\u00a0?" }];

export default function AtsPage() {
  return (
    <div className="content-page">
      <ContentHeader />

      <main>

      <section className="content-hero">
        <div className="content-hero-inner">
          <ContentHeroTitle kicker={landingText.footerAts} title="Qu'est-ce qu'un ATS ?" highlight="ATS" />
          <p className="content-lead">
            Tu envoies ta candidature. Quelques minutes plus tard, tu reçois un refus automatique. Pas de retour, pas d&apos;explication. La faute à l&apos;ATS&nbsp;? Pas forcément. Voici ce que les données disent vraiment.
          </p>
          <ContentUpdated page="ats" />
        </div>
      </section>

      <ContentToc items={TOC_ITEMS} />

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconFunnel />
          </div>
          <div className="content-section-body">
            <h2 id="ats-definition">L&apos;ATS, c&apos;est quoi&nbsp;?</h2>
            <p>
              Un ATS (Applicant Tracking System, ou logiciel de gestion des candidatures) est un outil utilisé par les entreprises pour traiter les candidatures à grande échelle. Il centralise les CV reçus, les organise, permet de les filtrer par mots-clés ou critères, et gère les communications avec les candidats.
            </p>
            <p>
              En 2026, Jobscan a détecté un ATS chez 97,4&nbsp;% des entreprises du Fortune 500, soit 487 sur 500 (
              <Out href={U.JOBSCAN_FORTUNE_500}>Jobscan</Out>
              ).
            </p>
            <div className="content-visual">
              <VisualAtsFlow />
            </div>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconAlert />
          </div>
          <div className="content-section-body">
            <h2 id="ats-role">Ce que l&apos;ATS fait vraiment (et ce qu&apos;il ne fait pas)</h2>
            <p>
              La croyance populaire veut que les ATS rejettent automatiquement 75&nbsp;% des CV avant qu&apos;un humain ne les lise. C&apos;est faux. Dès 2014, <Out href={U.FORTUNE_PREPTEL_2014}>Fortune</Out> attribuait ce chiffre à une étude de Preptel, une société de services aux chercheurs d&apos;emploi. <Out href={U.ENHANCV_ATS}>Enhancv</Out> note qu&apos;il circule généralement sans source ni donnée.
            </p>
            <p>
              La réalité, documentée par une enquête <Out href={U.ENHANCV_ATS}>Enhancv</Out> menée auprès de 25 recruteurs (septembre-octobre 2025)&nbsp;: 100&nbsp;% utilisent des questions d&apos;élimination binaires (autorisation de travail, licence requise, localisation), mais seulement 8&nbsp;% ont configuré un rejet automatique basé sur le contenu. 92&nbsp;% disent que leur système ne rejette pas automatiquement un CV pour sa mise en forme, son contenu ou son design.
            </p>
            <p>
              En clair&nbsp;: l&apos;ATS classe et organise, les humains rejettent. Le vrai problème n&apos;est pas un algorithme mystérieux - c&apos;est le volume. Selon les recruteurs interrogés par <Out href={U.ENHANCV_ATS}>Enhancv</Out>, un poste débutant ou administratif attire en moyenne 400 à 600 candidatures, et les postes de service client ou de support à distance dépassent souvent 1&nbsp;000 candidatures la première semaine.
            </p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconChecklist />
          </div>
          <div className="content-section-body">
            <h2 id="ats-parsing">Pourquoi certains CV passent mieux que d&apos;autres</h2>
            <p>Il y a deux vrais risques&nbsp;:</p>
            <ol>
              <li>
                <strong>Les questions d&apos;élimination.</strong> Si l&apos;offre exige 5 ans d&apos;expérience et que tu en as 2, tu es éliminé automatiquement - pas par un algorithme qui lit ton CV, mais parce que tu ne réponds pas au critère binaire posé.
              </li>
              <li>
                <strong>Le mauvais parsing.</strong> Les tableaux, zones de texte et mises en page multi-colonnes augmentent considérablement les risques d&apos;erreur de lecture. Un PDF passe bien s&apos;il est sur une colonne, avec des titres standards et un texte sélectionnable.{' '}
                <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
                {' '}conseille d&apos;en copier le texte pour vérifier qu&apos;il ressort dans le bon ordre. C&apos;est le PDF que génère AxeL Job. Certains ATS lisent encore mieux le DOCX&nbsp;: si l&apos;annonce demande un fichier Word, AxeL Job exporte aussi ton CV en DOCX.
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconSparkles />
          </div>
          <div className="content-section-body">
            <h2 id="ats-pour-toi">Ce que ça change pour toi</h2>
            <p className="content-callout">
              L&apos;objectif n&apos;est pas de «&nbsp;tromper&nbsp;» l&apos;ATS. C&apos;est de lui rendre la tâche facile. Format simple, mots-clés alignés avec l&apos;offre, sections bien nommées («&nbsp;Expérience&nbsp;», «&nbsp;Formation&nbsp;», «&nbsp;Compétences&nbsp;»)&nbsp;: c&apos;est tout ce qu&apos;il faut.
            </p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconSparkles />
          </div>
          <div className="content-section-body">
            <h2 id="ats-axel">Comment AxeL Job t&apos;aide&nbsp;?</h2>
            <p>
              AxeL Job utilise l&apos;IA pour adapter ton CV à chaque offre&nbsp;: reformulation du résumé, mise en avant des expériences pertinentes, intégration des mots-clés de l&apos;annonce de façon naturelle. Objectif&nbsp;: optimiser ton passage dans les ATS tout en gardant un CV honnête et lisible par les recruteurs.
            </p>
          </div>
        </div>
      </section>

      </main>

      <ContentCta signupId="ats-cta-signup" title="Passe les filtres ATS à chaque candidature" text="Adapte ton CV en un clic à chaque offre. Essai gratuit, sans carte bancaire." label="Essayer AxeL Job gratuitement" />

      <ContentFooter />
      <ContentScrollToTop />
    </div>
  );
}
