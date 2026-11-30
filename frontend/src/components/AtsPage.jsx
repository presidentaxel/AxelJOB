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

const TOC_ITEMS = [{ id: 'ats-definition', label: "L'ATS, c'est quoi\u00a0?" }, { id: 'ats-role', label: "Ce que l'ATS fait vraiment (et ce qu'il ne fait pas)" }, { id: 'ats-lecture', label: "Comment un ATS lit ton CV" }, { id: 'ats-parsing', label: "Pourquoi certains CV passent mieux que d'autres" }, { id: 'ats-format', label: "PDF ou DOCX\u00a0: quel format pour l'ATS\u00a0?" }, { id: 'ats-filtres', label: "Les filtres que les recruteurs utilisent vraiment" }, { id: 'ats-france', label: "Et en France\u00a0?" }, { id: 'ats-pour-toi', label: "Ce que ça change pour toi" }, { id: 'ats-checklist', label: "Checklist\u00a0: un CV prêt pour l'ATS" }, { id: 'ats-axel', label: "Comment AxeL Job t'aide\u00a0?" }];

export default function AtsPage() {
  return (
    <div className="content-page">
      <ContentHeader />

      <main>

      <section className="content-hero">
        <div className="content-hero-inner">
          <ContentHeroTitle kicker={landingText.footerAts} title="Qu'est-ce qu'un ATS ?" highlight="ATS" />
          <p className="content-lead">
            Un ATS (Applicant Tracking System) est le logiciel qui reçoit, range et filtre les candidatures pour le recruteur. Il rejette rarement un CV à sa place&nbsp;: dans une enquête <Out href={U.ENHANCV_ATS}>Enhancv</Out> menée en 2025, seuls 8&nbsp;% des recruteurs avaient configuré un rejet automatique fondé sur le contenu du CV. Le tri reste humain.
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
              Un ATS est un logiciel de gestion des candidatures&nbsp;: il centralise les CV, en extrait les informations et permet au recruteur de les trier par critères ou par mots-clés. Les grandes entreprises en sont presque toutes équipées&nbsp;: en 2026, <Out href={U.JOBSCAN_FORTUNE_500}>Jobscan</Out> a détecté un ATS chez 97,4&nbsp;% des entreprises du Fortune 500.
            </p>
            <p>
              Concrètement, l&apos;ATS sert à trois choses&nbsp;: diffuser l&apos;offre sur plusieurs sites, stocker les candidatures dans une base unique et aider le recruteur à les trier. Workday, SAP SuccessFactors, Oracle Taleo ou Greenhouse en sont des exemples, tout comme Flatchr ou Taleez, deux outils français.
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
              L&apos;ATS classe et filtre, mais c&apos;est le recruteur qui écarte. Dans l&apos;enquête <Out href={U.ENHANCV_ATS}>Enhancv</Out> menée auprès de 25 recruteurs, 92&nbsp;% disent que leur système ne rejette pas automatiquement un CV pour sa mise en forme, son contenu ou son design. Le rejet automatique vient surtout des questions d&apos;élimination du formulaire.
            </p>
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
            <h2 id="ats-lecture">Comment un ATS lit ton CV</h2>
            <p>
              L&apos;ATS commence par «&nbsp;parser&nbsp;» ton CV&nbsp;: il en extrait le texte pour remplir des champs (nom, postes, dates, diplômes, compétences). Si l&apos;extraction rate, le recruteur voit une fiche incomplète. Et sa première lecture est courte&nbsp;: 7,4 secondes en moyenne, selon l&apos;<Out href={U.LADDERS_EYE_TRACKING}>étude par eye-tracking de TheLadders</Out> (2018).
            </p>
            <p>
              <strong>Ce qui passe bien&nbsp;:</strong> du texte sélectionnable, une seule colonne, des titres de sections standards (Expérience, Formation, Compétences), des dates au même format partout, des listes à puces simples.
            </p>
            <p>
              <strong>Ce qui passe mal&nbsp;:</strong> le texte dans une image, les zones de texte, les tableaux de mise en page, les icônes à la place des mots, les informations placées dans l&apos;en-tête ou le pied de page. Le guide <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out> sur les ATS le rappelle&nbsp;: tableaux, zones de texte, en-têtes et images scannées rendent les informations plus difficiles à extraire.
            </p>
            <p>
              Un test simple, conseillé par ce même guide&nbsp;: sélectionne tout le texte de ton CV, copie-le et colle-le dans un éditeur de texte brut. Si tout est là, dans le bon ordre, un ATS le lira aussi. Si des blocs disparaissent ou se mélangent, simplifie la mise en page.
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
            <p>
              Deux choses font échouer un CV dans un ATS&nbsp;: une réponse éliminatoire au formulaire, et un fichier mal lu. Le filtrage par critères est massif&nbsp;: selon l&apos;étude <Out href={U.HBS_HIDDEN_WORKERS}>Hidden Workers</Out> (Harvard Business School et Accenture, 2021), plus de 90&nbsp;% des employeurs interrogés utilisent leur logiciel pour filtrer ou classer les candidats dès le départ.
            </p>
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
            <IconFunnel />
          </div>
          <div className="content-section-body">
            <h2 id="ats-format">PDF ou DOCX&nbsp;: quel format pour l&apos;ATS&nbsp;?</h2>
            <p>
              Envoie un PDF, sauf si l&apos;annonce demande un fichier Word. La plupart des recruteurs demandent un PDF, et un ATS le lit bien si son texte est sélectionnable, sur une colonne, avec des titres standards. Le format fait rarement échouer&nbsp;: 92&nbsp;% des recruteurs interrogés par <Out href={U.ENHANCV_ATS}>Enhancv</Out> disent que leur système ne rejette pas un CV pour sa forme.
            </p>
            <table>
              <thead>
                <tr><th scope="col">Critère</th><th scope="col">PDF</th><th scope="col">DOCX (Word)</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Quand l&apos;utiliser</th><td>Par défaut&nbsp;: c&apos;est le format que la plupart des recruteurs demandent</td><td>Quand l&apos;annonce ou le formulaire demande un fichier Word</td></tr>
                <tr><th scope="row">Lecture par les ATS</th><td>Bonne si le texte est sélectionnable, sur une colonne, avec des titres standards</td><td>Le format le mieux lu par certains ATS</td></tr>
                <tr><th scope="row">Mise en page</th><td>Figée&nbsp;: le recruteur voit exactement ce que tu as envoyé</td><td>Peut bouger selon le logiciel et les polices installées</td></tr>
                <tr><th scope="row">Risque principal</th><td>Un PDF «&nbsp;image&nbsp;» (scan, export en image)&nbsp;: l&apos;ATS n&apos;y trouve aucun texte</td><td>Tableaux et zones de texte mal convertis</td></tr>
                <tr><th scope="row">Avec AxeL Job</th><td>Export PDF lisible par les ATS&nbsp;: texte sélectionnable, une colonne, titres standards</td><td>Export Word disponible quand l&apos;annonce le demande</td></tr>
              </tbody>
            </table>
            <p>
              Dans les deux cas, la règle est la même&nbsp;: du texte, pas d&apos;image, une structure simple. Et respecte toujours la consigne de l&apos;annonce, même si tu préfères l&apos;autre format.
            </p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconFunnel />
          </div>
          <div className="content-section-body">
            <h2 id="ats-filtres">Les filtres que les recruteurs utilisent vraiment</h2>
            <p>
              Les recruteurs cherchent dans l&apos;ATS comme dans un moteur de recherche. Selon le rapport <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> «&nbsp;State of the Job Search&nbsp;» (2025), 76,4&nbsp;% filtrent d&apos;abord les candidats par compétences, 55,3&nbsp;% utilisent l&apos;intitulé du poste comme mot-clé et plus de 44&nbsp;% filtrent par années d&apos;expérience. Ces trois éléments doivent apparaître en toutes lettres.
            </p>
            <ul>
              <li><strong>Compétences&nbsp;:</strong> reprends celles de l&apos;offre telles qu&apos;elles sont écrites, dans ta section Compétences et dans tes expériences.</li>
              <li><strong>Intitulé de poste&nbsp;:</strong> place le titre exact de l&apos;offre en haut du CV, s&apos;il correspond à ton profil.</li>
              <li><strong>Années d&apos;expérience&nbsp;:</strong> écris des dates complètes (mois et année) pour chaque poste, afin que la durée se lise sans calcul.</li>
              <li><strong>Diplômes et certifications&nbsp;:</strong> écris le nom complet et l&apos;organisme, par exemple «&nbsp;DSCG&nbsp;» ou «&nbsp;certification professionnelle AMF&nbsp;».</li>
            </ul>
            <p>
              Le formulaire en ligne ajoute souvent des questions fermées&nbsp;: autorisation de travail, licence requise, localisation. Dans l&apos;enquête <Out href={U.ENHANCV_ATS}>Enhancv</Out>, tous les recruteurs les utilisent quand elles existent. Réponds-y avec exactitude&nbsp;: une mauvaise réponse écarte la candidature avant toute lecture du CV.
            </p>
          </div>
        </div>
      </section>

      <section className="content-section">
        <div className="content-section-inner content-prose">
          <div className="content-section-icon">
            <IconAlert />
          </div>
          <div className="content-section-body">
            <h2 id="ats-france">Et en France&nbsp;?</h2>
            <p>
              En France aussi, l&apos;offre d&apos;emploi reste la porte d&apos;entrée, et avec elle l&apos;outil qui gère les candidatures. Selon le baromètre <Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out> des pratiques de recrutement de cadres 2026, 84&nbsp;% des entreprises ont publié une offre pour au moins un recrutement de cadre en 2025, et 54&nbsp;% jugent que c&apos;est le canal le plus efficace.
            </p>
            <p>
              Le même baromètre, mené auprès de 1&nbsp;150 entreprises, montre que le tri ne s&apos;arrête pas au logiciel&nbsp;: 71&nbsp;% des entreprises font un entretien de présélection par téléphone, et 82&nbsp;% vérifient les diplômes, les références ou la présence en ligne des candidats. L&apos;IA reste peu utilisée pour recruter des cadres&nbsp;: 8&nbsp;% des entreprises y ont recours, surtout pour rédiger les offres.
            </p>
            <p>
              La principale difficulté citée par les recruteurs est le décalage entre les candidatures reçues et les profils recherchés (75&nbsp;% des entreprises). Un CV qui montre clairement qu&apos;il répond aux exigences de l&apos;offre se distingue donc vite.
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
            <h2 id="ats-pour-toi">Ce que ça change pour toi</h2>
            <p>
              Ton CV doit être facile à lire pour le logiciel, puis pour la personne qui le trie. Selon l&apos;étude «&nbsp;<Out href={U.HBS_HIDDEN_WORKERS}>Hidden Workers: Untapped Talent</Out>&nbsp;» (Harvard Business School et Accenture, 2021), 88&nbsp;% des employeurs interrogés reconnaissent que leur système de recrutement écarte des candidats hautement qualifiés, capables de faire le travail, parce qu&apos;ils ne correspondent pas exactement aux critères de l&apos;offre d&apos;emploi.
            </p>
            <p className="content-callout">
              L&apos;objectif n&apos;est pas de «&nbsp;tromper&nbsp;» l&apos;ATS. C&apos;est de lui rendre la tâche facile. Format simple, mots-clés alignés avec l&apos;offre, sections bien nommées («&nbsp;Expérience&nbsp;», «&nbsp;Formation&nbsp;», «&nbsp;Compétences&nbsp;»)&nbsp;: c&apos;est tout ce qu&apos;il faut.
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
            <h2 id="ats-checklist">Checklist&nbsp;: un CV prêt pour l&apos;ATS</h2>
            <p>
              Avant d&apos;envoyer, vérifie le format demandé, le texte sélectionnable, la colonne unique, les titres standards et les mots-clés de l&apos;offre. Ce dernier point pèse lourd&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), les candidats dont le CV reprend l&apos;intitulé du poste de l&apos;offre ont un taux d&apos;entretien 10,6 fois plus élevé.
            </p>
            <ul>
              <li>Le format demandé par l&apos;annonce&nbsp;: PDF par défaut, Word si c&apos;est demandé.</li>
              <li>Un texte sélectionnable&nbsp;: le test du copier-coller donne un texte complet, dans le bon ordre.</li>
              <li>Une seule colonne, sans tableau de mise en page ni zone de texte.</li>
              <li>Des titres de sections standards&nbsp;: Expérience, Formation, Compétences.</li>
              <li>Ton nom et tes coordonnées dans le corps du CV, pas dans l&apos;en-tête.</li>
              <li>Le titre du poste et les compétences de l&apos;offre, écrits comme dans l&apos;annonce.</li>
              <li>Des dates complètes (mois et année) pour chaque poste.</li>
              <li>Un nom de fichier clair, par exemple Prenom-Nom-CV.pdf.</li>
            </ul>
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
              AxeL Job adapte ton CV au texte de chaque offre&nbsp;: titre du poste, compétences et vocabulaire de l&apos;annonce, dans une mise en page lisible par les ATS. Ce travail paie&nbsp;: selon <Out href={U.HUNTR_TAILOR}>Huntr</Out>, qui a analysé 1,7 million de candidatures, un CV personnalisé multiplie par 2,21 le taux de conversion candidature → entretien.
            </p>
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
