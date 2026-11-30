import { ARTICLE_SOURCE_URLS as U } from '../content/articleSources.js';
import { contentSlug } from '../lib/contentSlug.js';
import ContentScrollToTop from './ContentScrollToTop';
import { landingText } from '../content/landingCopy.js';
import { CONTACT_EMAIL } from '../constants';
import { ContentHeader, ContentHeroTitle, ContentUpdated, ContentToc, ContentCta, ContentFooter } from './ContentChrome.jsx';

function Out({ href, children }) {
  return (
    <a href={href} className="content-source" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const IconDocument = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" /><path d="M16 13H8" /><path d="M16 17H8" /><path d="M10 9H8" />
  </svg>
);

const IconChecklist = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);

const IconXCircle = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><path d="m15 9-6 6" /><path d="m9 9 6 6" />
  </svg>
);

const IconBriefcase = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="14" x="2" y="7" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
  </svg>
);

const IconClock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
  </svg>
);

const IconSparkles = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
  </svg>
);

const IconChart = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" />
  </svg>
);

const ICONS = {
  document: IconDocument,
  checklist: IconChecklist,
  alert: IconXCircle,
  briefcase: IconBriefcase,
  clock: IconClock,
  sparkles: IconSparkles,
  chart: IconChart,
};

function ArticleLayout({ page, kicker, title, highlight, lead, sections, prose, signupId }) {
  const proseClass = prose ? ' content-prose' : '';
  const tocItems = sections.map((sec) => ({ id: contentSlug(sec.heading), label: sec.heading }));
  return (
    <div className="content-page">
      <ContentHeader />

      <main>

      <section className="content-hero">
        <div className="content-hero-inner">
          <ContentHeroTitle kicker={kicker} title={title} highlight={highlight} />
          <p className="content-lead">{lead}</p>
          <ContentUpdated page={page} />
        </div>
      </section>

      <ContentToc items={tocItems} />

      {sections.map((sec, i) => {
        const Icon = ICONS[sec.icon] || IconDocument;
        return (
          <section key={i} className={`content-section${sec.card ? ' content-section--card' : ''}`}>
            <div className={`content-section-inner${proseClass}`}>
              <div className="content-section-icon">
                <Icon />
              </div>
              <div className="content-section-body">
                <h2 id={contentSlug(sec.heading)}>{sec.heading}</h2>
                {sec.answer && <p>{sec.answer}</p>}
                {sec.body}
              </div>
            </div>
          </section>
        );
      })}

      </main>

      <ContentCta signupId={signupId} />

      <ContentFooter />
      <ContentScrollToTop />
    </div>
  );
}

const ARTICLES = {
  'modeles-cv': {
    prose: true,
    kicker: landingText.footerModeles,
    title: 'Modèles de CV : comment choisir le bon',
    highlight: 'bon',
    lead: (
      <>
        Un bon modèle de CV tient sur une colonne, utilise des titres standards (Expérience, Formation, Compétences) et une police sobre de 10 à 11 pt. La forme compte&nbsp;: dans le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out>, 46&nbsp;% des recruteurs disent qu&apos;une mise en page négligée les rend moins enclins à recruter.
      </>
    ),
    sections: [
      {
        icon: 'document',
        heading: 'Le piège du CV trop design',
        answer: (
          <>
            Un CV très graphique plaît à l&apos;œil mais se lit mal&nbsp;: colonnes, icônes, jauges et tableaux brouillent l&apos;extraction du texte. Le recruteur va vite, lui aussi&nbsp;: la première lecture dure 7,4 secondes en moyenne selon l&apos;<Out href={U.LADDERS_EYE_TRACKING}>étude par eye-tracking de TheLadders</Out> (2018), qui classe les mises en page chargées et multicolonnes parmi les moins efficaces.
          </>
        ),
        body: (
          <>
            <p>
              Un CV avec des colonnes, des icônes, des barres de progression ou des tableaux est attrayant visuellement. Mais le guide{' '}
              <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
              {' '}sur les ATS recommande une mise en page à une colonne avec des titres clairs, et rappelle que les tableaux, zones de texte, en-têtes et images scannées rendent les informations plus difficiles à extraire.
            </p>
            <p>Le paradoxe&nbsp;: le CV le plus beau sur écran est souvent le plus mal lu par un ATS.</p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: 'Les 3 formats qui existent',
        answer: (
          <>
            Il existe trois formats&nbsp;: chronologique inversé, fonctionnel et combiné. Le chronologique est le choix par défaut, car il montre ton parcours poste par poste, avec des dates. C&apos;est aussi ce que cherchent les filtres&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), plus de 44&nbsp;% des recruteurs filtrent les candidats par années d&apos;expérience.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Critère</th><th scope="col">Chronologique inversé</th><th scope="col">Fonctionnel</th><th scope="col">Combiné</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Organisation</th><td data-label="Chronologique inversé">Postes du plus récent au plus ancien, avec dates</td><td data-label="Fonctionnel">Blocs de compétences, sans historique détaillé</td><td data-label="Combiné">Résumé des compétences, puis postes datés</td></tr>
                <tr><th scope="row">Pour qui</th><td data-label="Chronologique inversé">Parcours continu dans un même domaine</td><td data-label="Fonctionnel">Reconversion, longues interruptions</td><td data-label="Combiné">Profils expérimentés aux compétences transversales</td></tr>
                <tr><th scope="row">Lecture par un ATS</th><td data-label="Chronologique inversé">La plus simple&nbsp;: postes et dates bien identifiés</td><td data-label="Fonctionnel">Difficile&nbsp;: postes et dates peu visibles</td><td data-label="Combiné">Bonne si chaque poste garde ses dates</td></tr>
                <tr><th scope="row">Perception du recruteur</th><td data-label="Chronologique inversé">Format attendu par défaut</td><td data-label="Fonctionnel">Peut faire douter de la trajectoire</td><td data-label="Combiné">Bien accueilli si l&apos;historique reste complet</td></tr>
                <tr><th scope="row">Point de vigilance</th><td data-label="Chronologique inversé">Rend visibles les interruptions de parcours</td><td data-label="Fonctionnel">Masque l&apos;historique et soulève des questions</td><td data-label="Combiné">Plus long à lire, risque de répétitions</td></tr>
              </tbody>
            </table>
            <p className="content-card">
              <strong>Le chronologique inversé</strong> (le plus courant)&nbsp;: les expériences sont listées de la plus récente à la plus ancienne. C&apos;est le format le plus reconnu par les recruteurs, notamment pour les postes qui valorisent un historique professionnel clair. À utiliser par défaut si tu as un parcours cohérent.
            </p>
            <p className="content-card">
              <strong>Le fonctionnel</strong>&nbsp;: organise le contenu par compétences plutôt que par chronologie. Utile pour les reconversions ou les périodes d&apos;inactivité. Problème&nbsp;: il liste les compétences sans l&apos;historique de postes, ce qui soulève des questions sur ta trajectoire professionnelle.
            </p>
            <p className="content-card">
              <strong>Le combiné</strong>&nbsp;: mélange les deux. Adapté aux profils expérimentés avec des compétences transversales fortes.
            </p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "Quel format choisir selon ton profil\u00a0?",
        answer: (
          <>
            Choisis selon ton parcours&nbsp;: chronologique si ton expérience suit une ligne claire, combiné si tu changes de métier avec des compétences transférables, fonctionnel seulement en dernier recours. Le recruteur cherche d&apos;abord l&apos;adéquation au poste&nbsp;: en France, 75&nbsp;% des entreprises citent le décalage entre candidatures et profils recherchés comme difficulté (<Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out>, 2026).
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Jeune diplômé&nbsp;:</strong> chronologique, avec la formation en tête, puis les stages, l&apos;alternance et les jobs étudiants utiles au poste.</li>
              <li><strong>Reconversion&nbsp;:</strong> combiné. Ouvre sur les compétences transférables, puis garde tous les postes datés pour montrer ton parcours.</li>
              <li><strong>Profil expérimenté&nbsp;:</strong> chronologique ou combiné. Détaille les postes récents et résume les plus anciens en une ligne chacun.</li>
              <li><strong>Parcours avec interruptions&nbsp;:</strong> chronologique, en nommant la période (formation, projet personnel, congé parental) plutôt qu&apos;en la cachant.</li>
              <li><strong>Indépendant ou consultant&nbsp;:</strong> chronologique, avec tes missions regroupées sous un même intitulé daté.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: "Ce qu'un bon modèle doit permettre",
        answer: (
          <>
            Un bon modèle laisse passer le contenu avant le décor&nbsp;: une colonne, des titres de sections standards, une police lisible et aucune information cachée dans l&apos;en-tête. Le choix de la police n&apos;est pas un détail&nbsp;: 35&nbsp;% des recruteurs interrogés par <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (2024) disent qu&apos;une police inadaptée les rend moins enclins à recruter.
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Une colonne unique</strong> (ou deux maximum, bien parsables)</li>
              <li><strong>Des titres de sections standards</strong>&nbsp;: Expérience, Formation, Compétences - pas «&nbsp;Mon parcours&nbsp;» ou «&nbsp;Ce que je sais faire&nbsp;»</li>
              <li>
                <strong>Une police lisible</strong>&nbsp;: une police sobre comme Arial ou Calibri. Tailles recommandées&nbsp;: 10-11pt pour le corps, 14-18pt pour ton nom.
              </li>
              <li>
                <strong>Pas d&apos;informations dans les en-têtes ou pieds de page</strong>&nbsp;:{' '}
                <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
                {' '}range les en-têtes parmi les zones dont le contenu est plus difficile à extraire&nbsp;: garde ton nom et tes coordonnées dans le corps du CV.
              </li>
            </ul>
            <p>AxeL Job te propose des templates pensés pour l&apos;ATS. Tu renseignes ton profil une fois, puis l&apos;IA adapte le contenu à chaque offre tout en gardant un rendu propre et professionnel.</p>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Photo, couleurs, icônes\u00a0: ce qui compte vraiment",
        answer: (
          <>
            En France, la photo n&apos;est pas obligatoire et n&apos;apporte rien à l&apos;ATS&nbsp;; les couleurs passent si elles restent sobres. Ce qui pénalise vraiment, c&apos;est le fond&nbsp;: 44&nbsp;% des recruteurs interrogés par <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (2024) disent qu&apos;un CV sans réalisations mesurables les rend moins enclins à recruter.
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Photo&nbsp;:</strong> si tu en mets une, choisis une photo professionnelle, petite, placée dans le corps du CV. Jamais en image de fond.</li>
              <li><strong>Couleurs&nbsp;:</strong> une couleur d&apos;accent pour les titres suffit. Le texte reste noir ou gris foncé, pour la lecture et l&apos;impression.</li>
              <li><strong>Icônes&nbsp;:</strong> écris «&nbsp;Tél.&nbsp;» et «&nbsp;E-mail&nbsp;» plutôt que des pictogrammes, que l&apos;ATS ne lit pas.</li>
              <li><strong>Jauges de compétences&nbsp;:</strong> remplace-les par un niveau écrit, par exemple «&nbsp;Anglais&nbsp;: C1&nbsp;» ou «&nbsp;Excel&nbsp;: avancé&nbsp;».</li>
              <li><strong>Informations personnelles&nbsp;:</strong> nom, téléphone, e-mail, ville et lien LinkedIn suffisent. L&apos;âge, la situation familiale et la nationalité ne sont pas nécessaires.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'document',
        heading: 'Longueur\u00a0: une ou deux pages\u00a0?',
        answer: (
          <>
            Une page suffit pour un profil junior, deux pages quand ton expérience le justifie. Les recruteurs acceptent la deuxième page&nbsp;: selon le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (625 recruteurs interrogés aux États-Unis), 54&nbsp;% des recruteurs s&apos;attendent à recevoir un CV de deux pages. En France, la page unique reste courante chez les juniors.
          </>
        ),
        body: (
          <>
            <p>
              Ce qui compte, c&apos;est la densité&nbsp;: chaque ligne doit servir le poste visé. L&apos;<Out href={U.LADDERS_EYE_TRACKING}>étude de TheLadders</Out> montre qu&apos;un recruteur intéressé passe autant de temps sur la deuxième page que sur la première, mais que ce temps dépend de l&apos;intérêt de la première page. Mets donc l&apos;essentiel en page 1.
            </p>
            <p>
              En pratique&nbsp;: une page pour un profil junior, deux pages au-delà de 5 ans d&apos;expérience.
            </p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "La règle d'or",
        answer: (
          <>
            Un bon modèle de CV disparaît derrière ton contenu&nbsp;: une colonne, des titres standards (Expérience, Formation, Compétences), une police de 10 à 11 pt et aucune information dans l&apos;en-tête. Le reste se joue sur le fond&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), 76,4&nbsp;% des recruteurs filtrent d&apos;abord les candidats par compétences.
          </>
        ),
        body: (
          <p className="content-callout">
            Un bon modèle de CV est celui qui disparaît&nbsp;: le recruteur ne voit pas le template, il voit tes expériences. La mise en page doit guider l&apos;œil, pas le distraire.
          </p>
        ),
      },
      {
        icon: 'checklist',
        heading: "Checklist avant d'envoyer ton CV",
        answer: (
          <>
            Avant d&apos;envoyer, relis ton CV comme un recruteur pressé&nbsp;: ton titre, ta dernière expérience et tes compétences clés doivent se voir tout de suite. Les détails comptent aussi&nbsp;: 42&nbsp;% des recruteurs interrogés par <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (2024) disent que les fautes de frappe les rendent moins enclins à recruter.
          </>
        ),
        body: (
          <>
            <ul>
              <li>Le titre du CV reprend l&apos;intitulé du poste visé.</li>
              <li>Une seule colonne, des titres de sections standards, aucune information dans l&apos;en-tête ou le pied de page.</li>
              <li>Chaque expérience a des dates complètes et au moins un résultat chiffré.</li>
              <li>Les compétences de l&apos;offre apparaissent avec les mêmes mots que dans l&apos;annonce.</li>
              <li>Le texte se sélectionne et se copie dans le bon ordre.</li>
              <li>Le CV a été relu, idéalement par quelqu&apos;un d&apos;autre.</li>
              <li>Le fichier est au format demandé, avec un nom clair&nbsp;: Prenom-Nom-CV.pdf.</li>
            </ul>
          </>
        ),
      },
    ],
  },
  'guide-cv': {
    prose: true,
    kicker: landingText.footerGuide,
    title: 'Comment faire un bon CV',
    highlight: 'bon',
    lead: (
      <>
        Un bon CV se comprend en quelques secondes&nbsp;: un titre aligné sur le poste, un résumé court, des expériences chiffrées et les compétences de l&apos;offre. Le premier tri est rapide&nbsp;: selon l&apos;<Out href={U.LADDERS_EYE_TRACKING}>étude par eye-tracking de TheLadders</Out> (2018), un recruteur consacre en moyenne 7,4 secondes à la première lecture d&apos;un CV.
      </>
    ),
    sections: [
      {
        icon: 'clock',
        heading: 'La réalité des premières secondes',
        answer: (
          <>
            Le premier tri dure quelques secondes, la lecture complète vient ensuite. Encore faut-il passer le premier coup d&apos;œil&nbsp;: titre et dernière expérience doivent se voir.
          </>
        ),
        body: (
          <>
            <p>
              Selon l&apos;<Out href={U.LADDERS_EYE_TRACKING}>étude par eye-tracking de TheLadders</Out> (2018), la première lecture d&apos;un CV dure 7,4 secondes en moyenne, et les recruteurs passent plus de temps sur les intitulés de poste que sur tout autre élément. Mets donc tes titres de poste en évidence.
            </p>
            <p>
              Ce n&apos;est pas du temps pour lire. C&apos;est du temps pour scanner. Ton CV doit donc être structuré pour que, en quelques secondes, le recruteur identifie&nbsp;: ton titre, ton expérience la plus récente, tes compétences clés.
            </p>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Les éléments d'un bon CV",
        answer: (
          <>
            Un bon CV contient cinq éléments&nbsp;: un titre aligné sur le poste visé, un résumé de 3 à 4 lignes, des expériences chiffrées, les compétences de l&apos;offre et une structure aérée. Le titre est le plus rentable&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), les CV qui reprennent l&apos;intitulé du poste de l&apos;offre ont un taux d&apos;entretien 10,6 fois plus élevé.
          </>
        ),
        body: (
          <>
            <h3>1. Un titre clair et ancré dans le poste visé</h3>
            <p>
              Pas «&nbsp;Professionnel dynamique et motivé&nbsp;» - mais «&nbsp;Analyste marketing junior | SEO &amp; Data&nbsp;». Reprends l&apos;intitulé de l&apos;offre quand il correspond à ton expérience&nbsp;: c&apos;est l&apos;élément que le recruteur cherche en premier.
            </p>
            <h3>2. Un résumé de 3-4 lignes en haut</h3>
            <p>Pas obligatoire, mais très efficace. Il doit répondre à trois questions&nbsp;: qui tu es professionnellement, quel impact tu as eu, et pourquoi tu corresponds à ce poste précis.</p>
            <h3>3. Des expériences avec des chiffres</h3>
            <p>
              Le guide{' '}
              <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
              {' '}sur les ATS conseille d&apos;illustrer chaque compétence dans la section Expérience, pour que le recruteur voie comment tu l&apos;as utilisée. La formule&nbsp;: Verbe d&apos;action + contexte + résultat mesurable. Exemple&nbsp;: «&nbsp;Géré un portefeuille de 15 clients → +22&nbsp;% de satisfaction mesurée en NPS&nbsp;».
            </p>
            <h3>4. Des compétences alignées sur l&apos;offre</h3>
            <p>
              Reprends les mots exacts de l&apos;offre d&apos;emploi. Pas les synonymes - les mots exacts. Selon l&apos;étude «&nbsp;
              <Out href={U.HBS_HIDDEN_WORKERS}>Hidden Workers: Untapped Talent</Out>
              &nbsp;» (Harvard Business School et Accenture, 2021), 88&nbsp;% des employeurs interrogés reconnaissent que leur système de recrutement écarte des candidats hautement qualifiés, capables de faire le travail, parce qu&apos;ils ne correspondent pas exactement aux critères de l&apos;offre d&apos;emploi.
            </p>
            <h3>5. Une structure aérée</h3>
            <p>
              Ton titre, ton expérience la plus récente et tes compétences clés doivent être visibles immédiatement, pas enfouis dans un bloc de texte dense. Utilise des titres de sections standards, des puces courtes et de l&apos;espace blanc.
            </p>
          </>
        ),
      },
      {
        icon: 'alert',
        heading: "Ce qu'il faut éviter",
        answer: (
          <>
            Évite les adjectifs vides, les fautes et les expériences sans résultat. Ce sont des signaux négatifs mesurés&nbsp;: dans le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out>, 44&nbsp;% des recruteurs disent qu&apos;un CV sans réalisations mesurables les rend moins enclins à recruter, et 42&nbsp;% en disent autant des fautes de frappe.
          </>
        ),
        body: (
          <>
            <p>
              Les adjectifs vides. «&nbsp;Dynamique, rigoureux, autonome&nbsp;»&nbsp;: tout le monde les écrit, personne ne les lit. Remplace-les par des faits&nbsp;: un chiffre, un contexte, un résultat. Et soigne l&apos;orthographe&nbsp;: d&apos;après <Out href={U.MIT_SLOAN_AI_RESUME}>MIT Sloan</Out>, les candidats avec plus de 99&nbsp;% de mots correctement orthographiés sont embauchés près de 3 fois plus souvent dans leur premier mois que ceux en dessous de 90&nbsp;% de mots bien orthographiés.
            </p>
            <p>
              AxeL Job adapte ton CV à chaque offre à partir du texte de l&apos;annonce - mots-clés, formulations, mise en avant des expériences pertinentes - pour t&apos;aider à appliquer ces règles sans tout réécrire à la main.
            </p>
          </>
        ),
      },
    ],
  },
  'erreurs-cv': {
    prose: true,
    kicker: landingText.footerErreurs,
    title: 'Erreurs fréquentes dans un CV',
    highlight: 'fréquentes',
    lead: (
      <>
        Les sept erreurs les plus courantes dans un CV sont les fautes, le CV identique pour toutes les offres, l&apos;adresse e-mail peu sérieuse, le format illisible, les compétences sans contexte, la mauvaise longueur et le résumé vague. Elles pèsent&nbsp;: 46&nbsp;% des recruteurs interrogés par <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (2024) disent qu&apos;une mise en page négligée les rend moins enclins à recruter.
      </>
    ),
    sections: [
      {
        icon: 'alert',
        heading: 'Les 7 erreurs à corriger',
        answer: (
          <>
            Corrige d&apos;abord ce qui se voit en premier&nbsp;: l&apos;orthographe, le format et l&apos;absence de résultats. Ce dernier point est souvent sous-estimé&nbsp;: dans le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (625 recruteurs interrogés aux États-Unis), 44&nbsp;% des recruteurs disent qu&apos;un CV sans réalisations mesurables les rend moins enclins à recruter.
          </>
        ),
        body: (
          <>
            <div className="content-error-block content-card">
              <h3>Erreur n°1&nbsp;: Les fautes d&apos;orthographe</h3>
              <p>
                C&apos;est la plus éliminatoire. Selon le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (625 recruteurs interrogés aux États-Unis), 42&nbsp;% des recruteurs disent que les fautes de frappe les rendent moins enclins à recruter un candidat. Ce n&apos;est pas de la sévérité&nbsp;: c&apos;est un signal sur ta capacité d&apos;attention dans ton travail. L&apos;étude <Out href={U.MIT_SLOAN_AI_RESUME}>MIT Sloan</Out> confirme le coût réel&nbsp;: les candidats avec moins de 90&nbsp;% de mots correctement orthographiés n&apos;ont que 3&nbsp;% de chances d&apos;être recrutés dans leur premier mois.
              </p>
              <div className="content-solution"><strong>Solution&nbsp;:</strong> relis à voix haute, utilise un correcteur, fais relire par quelqu&apos;un.</div>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°2&nbsp;: Envoyer le même CV partout</h3>
              <p>
                Selon le rapport <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> «&nbsp;State of the Job Search&nbsp;» (2025), 55,3&nbsp;% des 384 recruteurs interrogés disent apprécier les CV adaptés à l&apos;offre. Un CV identique pour toutes les candidatures passe à côté des mots-clés de chaque annonce.
              </p>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°3&nbsp;: Une adresse email non professionnelle</h3>
              <p>
                Une adresse fantaisiste donne une mauvaise première impression avant même la lecture du CV. Utilise une adresse au format prenom.nom@domaine.com.
              </p>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°4&nbsp;: Un format illisible par l&apos;ATS</h3>
              <p>
                Colonnes, tableaux, graphiques, barres de compétences en image&nbsp;: tout ce que tu ne peux pas copier-coller en texte brut, l&apos;ATS ne peut pas le lire non plus. Le guide{' '}
                <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
                {' '}sur les ATS le rappelle&nbsp;: les tableaux, zones de texte, en-têtes et images scannées rendent les informations plus difficiles à extraire.
              </p>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°5&nbsp;: Ne pas contextualiser ses compétences</h3>
              <p>
                Une liste de compétences isolées ne prouve rien. Le guide{' '}
                <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
                {' '}sur les ATS conseille de garder une liste courte et d&apos;illustrer chaque compétence dans la section Expérience, pour que le recruteur voie comment tu l&apos;as utilisée. Exemple&nbsp;:  «&nbsp;Python, SQL, Tableau&nbsp;» →  «&nbsp;Développé un modèle Python analysant 50&nbsp;000 données clients, réduisant le temps de reporting de 40&nbsp;%&nbsp;».
              </p>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°6&nbsp;: Un CV trop long ou trop court</h3>
              <p>
                Selon le Hiring Trends Survey 2024 de <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (625 recruteurs interrogés aux États-Unis), 54&nbsp;% des recruteurs s&apos;attendent à recevoir un CV de deux pages. À l&apos;inverse, un CV d&apos;une seule page pour un profil de 10 ans d&apos;expérience envoie un signal de sous-qualification.
              </p>
            </div>
            <div className="content-error-block content-card">
              <h3>Erreur n°7&nbsp;: Un résumé vague ou absent</h3>
              <p>
                «&nbsp;Professionnel passionné et polyvalent&nbsp;» ne dit rien de toi. Un bon résumé répond à trois questions simples&nbsp;: qui tu es professionnellement, quel impact tu as eu, et en quoi tu corresponds à ce que l&apos;entreprise cherche.
              </p>
            </div>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "Comment AxeL Job t'aide",
        answer: (
          <>
            AxeL Job traite deux erreurs d&apos;un coup&nbsp;: le CV générique et le format illisible. Il adapte ton CV au texte de chaque offre, dans une mise en page lisible par les ATS.
          </>
        ),
        body: (
          <p>
            L&apos;outil génère des CV adaptés à chaque offre, avec une structure claire et des formulations alignées sur l&apos;annonce. Tu gardes le contrôle du contenu tout en limitant les erreurs de format et de ciblage.
          </p>
        ),
      },
    ],
  },
  'cv-par-metier': {
    prose: true,
    kicker: landingText.footerMetier,
    title: 'CV par secteur : tech, marketing, finance',
    highlight: 'secteur',
    lead: (
      <>
        Un CV par métier reprend le vocabulaire du secteur&nbsp;: outils, diplômes, certifications et indicateurs que le recruteur va chercher. C&apos;est ainsi qu&apos;il te trouve dans un ATS&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), 76,4&nbsp;% des recruteurs filtrent d&apos;abord les candidats par compétences. En France, ajoute les repères locaux&nbsp;: diplômes, logiciels et régulateurs.
      </>
    ),
    sections: [
      {
        icon: 'briefcase',
        card: true,
        heading: 'Tech & développement',
        answer: (
          <>
            En tech, le recruteur cherche une stack précise et la preuve que tu l&apos;as utilisée. Écris l&apos;intitulé exact du poste, puis les langages, outils et méthodes de l&apos;offre. L&apos;intitulé compte&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), 55,3&nbsp;% des recruteurs l&apos;utilisent comme mot-clé. Écris «&nbsp;Développeur back-end Python&nbsp;», pas seulement «&nbsp;Développeur&nbsp;».
          </>
        ),
        body: (
          <>
            <p>
              En tech, les recruteurs et ATS cherchent des compétences techniques précises et vérifiables. Pour un poste en informatique, les mots-clés typiques incluent des langages (Python, Java, SQL), des systèmes (Linux, AWS, Azure), et des pratiques (CI/CD, Agile, DevOps).
            </p>
            <p>
              La règle d&apos;or en tech&nbsp;: ne liste jamais un outil en isolation. Le guide{' '}
              <Out href={U.EDLIGO_1000_CV}>EDLIGO</Out>
              {' '}sur les ATS conseille d&apos;illustrer chaque compétence dans la section Expérience, pour que le recruteur voie comment tu l&apos;as utilisée. Au lieu de «&nbsp;Python, Java, SQL&nbsp;», écris&nbsp;: «&nbsp;Développé des applications d&apos;analyse de données en Python et SQL, réduisant le temps de reporting de 40&nbsp;%.&nbsp;»
            </p>
            <p><strong>Mots-clés à ne pas oublier selon le poste&nbsp;:</strong></p>
            <ul>
              <li><strong>Développeur</strong>&nbsp;: stack technique complète + niveau (junior/senior), méthodes Agile/Scrum</li>
              <li><strong>Data analyst</strong>&nbsp;: Python/R, SQL, Tableau/Power BI, machine learning, ETL</li>
              <li><strong>Product Manager</strong>&nbsp;: roadmap, OKR, KPI, user story, A/B testing, go-to-market</li>
              <li><strong>En France&nbsp;:</strong> cite ton diplôme (école d&apos;ingénieurs, master, titre RNCP) et ton alternance, et la conformité RGPD si le poste touche aux données personnelles.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'briefcase',
        card: true,
        heading: 'Marketing',
        answer: (
          <>
            En marketing, le recruteur veut des résultats chiffrés et les outils que tu maîtrises. Chaque campagne citée doit avoir un indicateur&nbsp;: trafic, conversion, coût d&apos;acquisition. Un CV sans chiffres pèse&nbsp;: 44&nbsp;% des recruteurs interrogés par <Out href={U.RESUME_GENIUS_HIRING_2024}>Resume Genius</Out> (2024) sont moins enclins à recruter un candidat sans réalisations mesurables.
          </>
        ),
        body: (
          <>
            <p>
              En marketing, le profil est dual&nbsp;: les CV doivent équilibrer maîtrise des plateformes techniques et capacités créatives.
            </p>
            <p>
              Les mots-clés pertinents&nbsp;: «&nbsp;customer acquisition cost (CAC)&nbsp;», «&nbsp;conversion rate optimization (CRO)&nbsp;», «&nbsp;marketing automation&nbsp;». Les outils comptent&nbsp;: HubSpot, Google Analytics, Salesforce, Semrush, Meta Ads.
            </p>
            <p><strong>Ce que les recruteurs regardent en premier&nbsp;:</strong></p>
            <ul>
              <li>Des résultats chiffrés sur des campagnes (ex.&nbsp;: «&nbsp;+35&nbsp;% de trafic organique en 6 mois&nbsp;»)</li>
              <li>La maîtrise des canaux (SEO, SEA, social, email, contenu)</li>
              <li>La capacité à lier les actions marketing aux revenus (ROAS, CPL, LTV)</li>
            </ul>
            <p>
              À éviter&nbsp;: les descriptions de poste sans résultats («&nbsp;j&apos;ai géré les réseaux sociaux&nbsp;»). Remplace par des faits.
            </p>
            <p>
              En France, ajoute la conformité RGPD et les règles de la CNIL pour l&apos;e-mailing et les cookies, et les outils courants sur le marché français, comme Brevo pour l&apos;e-mailing ou Matomo pour la mesure d&apos;audience.
            </p>
          </>
        ),
      },
      {
        icon: 'briefcase',
        card: true,
        heading: 'Finance & gestion',
        answer: (
          <>
            En finance, le recruteur cherche des diplômes, des logiciels et une connaissance de la réglementation française. Cite le DSCG ou le DEC, Sage ou Cegid, et l&apos;AMF ou l&apos;ACPR selon ton secteur. Ces éléments sont contrôlés&nbsp;: selon l&apos;<Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out> (2026), 82&nbsp;% des entreprises vérifient les diplômes, les références ou la présence en ligne des candidats cadres.
          </>
        ),
        body: (
          <>
            <p>
              En finance, les CV doivent mettre l&apos;accent sur l&apos;impact quantifiable et la maîtrise des obligations réglementaires. Les repères que les recruteurs cherchent en France&nbsp;:
            </p>
            <ul>
              <li><strong>Diplômes&nbsp;:</strong> DCG, DSCG, puis DEC (diplôme d&apos;expertise comptable) pour la filière comptable&nbsp;; master CCA, finance ou école de commerce pour le contrôle de gestion et la finance d&apos;entreprise.</li>
              <li><strong>Logiciels&nbsp;:</strong> Sage ou Cegid dans les PME et les cabinets, SAP ou Oracle dans les grands groupes, Excel avancé partout&nbsp;; Bloomberg pour les marchés.</li>
              <li><strong>Normes et obligations&nbsp;:</strong> plan comptable général (PCG), normes IFRS, liasse fiscale, clôtures mensuelles et annuelles.</li>
              <li><strong>Régulateurs&nbsp;:</strong> l&apos;AMF et sa certification professionnelle pour les métiers de l&apos;investissement, l&apos;ACPR pour la banque et l&apos;assurance (conformité, contrôle interne, risques).</li>
            </ul>
            <p>
              Formulation efficace&nbsp;: «&nbsp;Créé des modèles financiers ayant amélioré la précision des prévisions budgétaires de 25&nbsp;%.&nbsp;»
            </p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: 'Le principe commun aux trois secteurs',
        answer: (
          <>
            Dans tous les secteurs, chaque compétence doit être prouvée par un fait. Les savoir-être comptent autant&nbsp;: selon le baromètre <Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out> 2026, 96&nbsp;% des entreprises jugent les compétences comportementales au moins aussi importantes que les compétences techniques, et 41&nbsp;% les évaluent par des tests ou des mises en situation.
          </>
        ),
        body: (
          <>
            <p>
              Les termes génériques comme «&nbsp;orienté résultats&nbsp;» ou «&nbsp;analytique&nbsp;», sans preuve concrète associée, n&apos;apprennent rien au recruteur. Associe toujours un attribut à un résultat vérifiable.
            </p>
            <p>
              AxeL Job t&apos;aide à adapter ton CV à chaque offre, quel que soit ton secteur - en intégrant les mots-clés de l&apos;annonce dans un contenu honnête et structuré.
            </p>
          </>
        ),
      },
    ],
  },
  'cv-adapte-chaque-offre': {
    prose: true,
    kicker: landingText.footerAdapte,
    title: 'CV adapté à chaque offre',
    highlight: 'adapté',
    lead: (
      <>
        Oui, il faut adapter son CV à chaque offre&nbsp;: reprendre l&apos;intitulé du poste, les compétences demandées et le vocabulaire de l&apos;annonce. C&apos;est ce qui rapporte le plus d&apos;entretiens&nbsp;: selon le rapport <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> «&nbsp;State of the Job Search&nbsp;» (2025), les CV qui reprennent l&apos;intitulé du poste de l&apos;offre ont un taux d&apos;entretien 10,6 fois plus élevé.
      </>
    ),
    sections: [
      {
        icon: 'chart',
        heading: 'Ce que disent les données',
        answer: (
          <>
            Côté recruteurs, le besoin est clair&nbsp;: en France, 75&nbsp;% des entreprises citent le décalage entre candidatures reçues et profils recherchés comme difficulté (<Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out>, 2026).
          </>
        ),
        body: (
          <>
            <p>
              Selon le rapport <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> «&nbsp;State of the Job Search&nbsp;» (2025), qui porte sur plus de 2,5 millions de candidatures, les candidats dont le CV reprend l&apos;intitulé du poste de l&apos;offre ont un taux d&apos;entretien 10,6 fois plus élevé. Dans le même rapport, 55,3&nbsp;% des 384 recruteurs interrogés disent apprécier les CV adaptés à l&apos;offre.
            </p>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: 'Pourquoi ça fonctionne',
        answer: (
          <>
            Un CV adapté fonctionne pour deux raisons&nbsp;: il contient les mots que le recruteur tape dans l&apos;ATS, et il montre que tu as lu l&apos;offre. Les recherches se font par mots-clés&nbsp;: selon <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), 76,4&nbsp;% des recruteurs filtrent d&apos;abord les candidats par compétences et 55,3&nbsp;% par intitulé de poste.
          </>
        ),
        body: (
          <>
            <p>Il y a deux raisons&nbsp;:</p>
            <ol>
              <li>
                <strong>Les mots-clés.</strong> Selon l&apos;étude «&nbsp;
                <Out href={U.HBS_HIDDEN_WORKERS}>Hidden Workers: Untapped Talent</Out>
                &nbsp;» (Harvard Business School et Accenture, 2021), 88&nbsp;% des employeurs interrogés reconnaissent que leur système de recrutement écarte des candidats hautement qualifiés, capables de faire le travail, parce qu&apos;ils ne correspondent pas exactement aux critères de l&apos;offre d&apos;emploi. Un CV générique rate ces correspondances, même si l&apos;expérience est pertinente.
              </li>
              <li>
                <strong>Le signal d&apos;intention.</strong> Un CV adapté montre que tu as lu l&apos;offre, compris le rôle, et pris le temps de faire le lien avec ton parcours. Dans un processus où le recruteur reçoit des centaines de candidatures similaires, cela se voit.
              </li>
            </ol>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "Ce qu'adapter un CV veut vraiment dire",
        answer: (
          <>
            Adapter son CV, ce n&apos;est pas le réécrire&nbsp;: c&apos;est changer le titre, réordonner les compétences, reprendre le vocabulaire de l&apos;offre et ajuster le résumé. Ces retouches se remarquent&nbsp;: selon le rapport <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out> (2025), 55,3&nbsp;% des 384 recruteurs interrogés disent apprécier les CV adaptés à l&apos;offre.
          </>
        ),
        body: (
          <>
            <p>Adapter son CV ne signifie pas tout réécrire. Dans la pratique, c&apos;est&nbsp;:</p>
            <ul>
              <li>
                Changer le titre pour qu&apos;il corresponde exactement au titre du poste dans l&apos;offre (
                <Out href={U.JOBSCAN_STATE_2025}>Jobscan</Out>
                &nbsp;: taux d&apos;entretien ×10,6)
              </li>
              <li>Réordonner les compétences pour mettre en avant celles explicitement mentionnées dans l&apos;offre</li>
              <li>Ajuster les bullet points d&apos;expérience pour utiliser le vocabulaire de l&apos;offre (ex.&nbsp;: si l&apos;offre dit «&nbsp;pilotage de projets&nbsp;», ton CV doit dire «&nbsp;pilotage de projets&nbsp;», pas «&nbsp;gestion de projets&nbsp;»)</li>
              <li>Adapter le résumé introductif pour l&apos;ancrer dans le contexte de l&apos;entreprise et du poste</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'clock',
        heading: 'Le coût de la personnalisation',
        answer: (
          <>
            Adapter un CV demande du temps à chaque candidature&nbsp;: relire l&apos;annonce, repérer ses mots-clés, retoucher le titre et plusieurs sections. Ce temps n&apos;est pas perdu&nbsp;: en France, une entreprise reçoit en moyenne 15 candidatures pour un poste de cadre, selon l&apos;<Out href={U.APEC_RECRUTEMENT_2026}>Apec</Out> (2026). Un CV ciblé se distingue vite dans ce lot.
          </>
        ),
        body: (
          <p>
            Le frein principal, c&apos;est le temps&nbsp;: à chaque offre, il faut relire l&apos;annonce, repérer ses mots-clés et réécrire plusieurs sections du CV. C&apos;est là que les outils d&apos;IA entrent en jeu&nbsp;: en analysant l&apos;offre et en adaptant automatiquement le CV, ils réduisent ce temps à quelques minutes - sans changer le fond, en optimisant la forme et les mots-clés.
          </p>
        ),
      },
      {
        icon: 'sparkles',
        heading: 'Comment ça marche avec AxeL Job\u00a0?',
        answer: (
          <>
            Avec AxeL Job, tu remplis ton profil une fois, puis tu colles chaque annonce&nbsp;: l&apos;IA adapte le titre, le résumé, l&apos;ordre des expériences et le vocabulaire. Tu relis, tu modifies, tu exportes. L&apos;objectif est de passer les filtres des grandes entreprises&nbsp;: 97,4&nbsp;% du Fortune 500 utilise un ATS (<Out href={U.JOBSCAN_FORTUNE_500}>Jobscan</Out>, 2026).
          </>
        ),
        body: (
          <>
            <p>
              Tu renseignes ton profil une fois (expériences, formation, compétences). Pour chaque candidature, tu colles le texte de l&apos;annonce. L&apos;IA adapte ton CV&nbsp;: résumé reformulé avec les mots-clés de l&apos;offre, expériences réordonnées ou mises en avant, formulations alignées sur l&apos;annonce. Tu gardes le contrôle, tu peux modifier avant d&apos;exporter en PDF.
            </p>
            <p>
              AxeL Job <strong>adapte automatiquement le contenu à chaque annonce</strong>. Tu n&apos;as pas à copier-coller les mots-clés toi-même&nbsp;; l&apos;IA les intègre de façon naturelle à partir du texte de l&apos;offre.
            </p>
          </>
        ),
      },
    ],
  },
  'score-ats': {
    prose: true,
    kicker: landingText.footerScoreAts,
    title: "Comment est calculé le score ATS AxeL Job",
    highlight: 'calculé',
    lead: (
      <>
        Le score ATS d&apos;AxeL Job est une note sur 100 calculée par des règles fixes, sans IA&nbsp;: le même CV face à la même annonce obtient toujours le même score. Il y a deux scores. L&apos;<strong>adéquation à l&apos;offre</strong> mesure si ton CV reprend les mots-clés, l&apos;intitulé et les compétences de l&apos;annonce. La <strong>lisibilité machine</strong> vérifie qu&apos;un logiciel de recrutement peut lire ton CV sans se tromper. Ce n&apos;est pas la note d&apos;un vrai ATS d&apos;éditeur&nbsp;: c&apos;est un indicateur pour savoir quoi corriger.
      </>
    ),
    sections: [
      {
        icon: 'chart',
        heading: "Deux scores, deux questions",
        answer: (
          <>
            AxeL Job calcule deux scores distincts, parce qu&apos;un CV peut échouer de deux façons&nbsp;: ne pas correspondre à l&apos;annonce, ou être mal lu par le logiciel. Un <a href="/ats">ATS</a> doit d&apos;abord extraire ton texte, puis le recruteur y cherche des mots-clés.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Score</th><th scope="col">Question posée</th><th scope="col">Où tu le vois</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Adéquation à l&apos;offre</th><td data-label="Question posée">Ton CV parle-t-il le langage de l&apos;annonce&nbsp;?</td><td data-label="Où tu le vois">Après chaque adaptation, avec le score avant et après</td></tr>
                <tr><th scope="row">Lisibilité machine</th><td data-label="Question posée">Un logiciel de recrutement peut-il lire ton CV dans le bon ordre&nbsp;?</td><td data-label="Où tu le vois">Dans l&apos;éditeur de mise en page (mode Bêta), avec des conseils pour corriger</td></tr>
              </tbody>
            </table>
            <p>Les deux scores sont <strong>déterministes</strong>&nbsp;: ils appliquent des règles écrites à l&apos;avance, sans modèle d&apos;IA. L&apos;IA sert à adapter ton CV, pas à le noter. Une note peut donc s&apos;expliquer ligne par ligne.</p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "Le score d'adéquation à l'offre",
        answer: (
          <>
            Le score d&apos;adéquation compare ton CV aux mots-clés repérés dans l&apos;annonce. Il combine cinq critères, chacun noté sur 100&nbsp;; les mots-clés de l&apos;offre pèsent le plus. Le détail par critère et son poids s&apos;affichent quand tu cliques sur le score dans l&apos;application.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Critère</th><th scope="col">Ce qui est vérifié</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Mots-clés</th><td data-label="Ce qui est vérifié">Part des mots-clés de l&apos;annonce retrouvés dans ton CV (titre, résumé, expériences, compétences, formations, projets). Un mot retrouvé sous une forme proche (pluriel, autre terminaison) compte à moitié.</td></tr>
                <tr><th scope="row">Section ATS</th><td data-label="Ce qui est vérifié">Présence des mots-clés de l&apos;offre dans la section de mots-clés destinée aux ATS qu&apos;AxeL Job ajoute au CV.</td></tr>
                <tr><th scope="row">Structure</th><td data-label="Ce qui est vérifié">Titre professionnel, résumé développé, expériences avec puces, puces qui commencent par un verbe d&apos;action, coordonnées, au moins trois compétences techniques, formation, résultats chiffrés.</td></tr>
                <tr><th scope="row">Titre</th><td data-label="Ce qui est vérifié">Les mots de l&apos;intitulé du poste présents dans ton titre professionnel.</td></tr>
                <tr><th scope="row">Compétences</th><td data-label="Ce qui est vérifié">Les mots-clés de l&apos;offre présents dans tes compétences, ton résumé et tes expériences.</td></tr>
              </tbody>
            </table>
            <p>Les mots-clés de l&apos;annonce sont extraits automatiquement de son texte&nbsp;: intitulé du poste, termes et expressions qui reviennent. Si tu renseignes l&apos;intitulé exact du poste au moment de l&apos;adaptation, le critère «&nbsp;Titre&nbsp;» est plus fiable.</p>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Le score de lisibilité machine",
        answer: (
          <>
            Le score de lisibilité part de 100. Chaque choix de mise en page qui gêne la lecture automatique retire des points, et quelques bonnes pratiques en redonnent, sans dépasser 100. Le coach de l&apos;éditeur liste chaque règle appliquée et propose une correction.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Ce qui est vérifié</th><th scope="col">Effet</th><th scope="col">Pourquoi</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Mise en page en tableau</th><td data-label="Effet">Baisse forte</td><td data-label="Pourquoi">Un tableau est souvent lu ligne par ligne&nbsp;: les colonnes se mélangent.</td></tr>
                <tr><th scope="row">Deux colonnes ou plus</th><td data-label="Effet">Baisse moyenne (forte à partir de trois)</td><td data-label="Pourquoi">L&apos;ordre de lecture devient ambigu.</td></tr>
                <tr><th scope="row">Barre latérale</th><td data-label="Effet">Baisse moyenne</td><td data-label="Pourquoi">Elle peut être lue avant ou après le contenu principal.</td></tr>
                <tr><th scope="row">Police non standard</th><td data-label="Effet">Baisse moyenne</td><td data-label="Pourquoi">Les polices courantes (Arial, Calibri, Helvetica, Georgia, Roboto…) sont les plus sûres.</td></tr>
                <tr><th scope="row">Texte hors 9 à 12&nbsp;pt</th><td data-label="Effet">Baisse légère</td><td data-label="Pourquoi">Trop petit, il se lit mal&nbsp;; trop grand, il signale un CV creux.</td></tr>
                <tr><th scope="row">Identité, contact, expériences, formation ou compétences absents</th><td data-label="Effet">Baisse forte à moyenne</td><td data-label="Pourquoi">Ce sont les champs que l&apos;ATS cherche à remplir.</td></tr>
                <tr><th scope="row">Photo</th><td data-label="Effet">Baisse légère, pour information</td><td data-label="Pourquoi">Un ATS ne lit pas la photo. Le choix de la garder t&apos;appartient.</td></tr>
                <tr><th scope="row">Dates dans un format inhabituel</th><td data-label="Effet">Baisse légère</td><td data-label="Pourquoi">Un même format partout («&nbsp;09/2024&nbsp;», «&nbsp;2024&nbsp;», «&nbsp;en cours&nbsp;») se lit sans ambiguïté.</td></tr>
                <tr><th scope="row">Une seule colonne, titres de section standards, contact en haut, dates cohérentes</th><td data-label="Effet">Bonus</td><td data-label="Pourquoi">La lecture suit l&apos;ordre du CV et chaque section est reconnue.</td></tr>
              </tbody>
            </table>
            <p>En mise en page libre, des règles vérifient en plus l&apos;ordre de lecture&nbsp;: ton nom doit être lu en premier, le résumé avant les expériences, le contact près du haut de la page, et aucun bloc ne doit dépasser de la page.</p>
            <p>Le détail des points par règle n&apos;est pas publié ici&nbsp;: le coach te les montre sur ton propre CV, ce qui est plus utile qu&apos;un barème théorique.</p>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: "Exemple\u00a0: le même CV avant et après adaptation",
        answer: (
          <>
            Exemple fictif, à titre d&apos;illustration&nbsp;: Camille, chargée de communication, postule à une offre de «&nbsp;chargé de marketing digital&nbsp;». Les scores ci-dessous ont été calculés avec les règles actuelles du score d&apos;adéquation, sur un CV et une annonce inventés pour l&apos;exemple.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Critère</th><th scope="col">CV générique</th><th scope="col">CV adapté</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Mots-clés</th><td data-label="CV générique">2</td><td data-label="CV adapté">100</td></tr>
                <tr><th scope="row">Section ATS</th><td data-label="CV générique">0</td><td data-label="CV adapté">100</td></tr>
                <tr><th scope="row">Structure</th><td data-label="CV générique">70</td><td data-label="CV adapté">82</td></tr>
                <tr><th scope="row">Titre</th><td data-label="CV générique">0</td><td data-label="CV adapté">67</td></tr>
                <tr><th scope="row">Compétences</th><td data-label="CV générique">2</td><td data-label="CV adapté">100</td></tr>
                <tr><th scope="row">Score d&apos;adéquation</th><td data-label="CV générique">15/100</td><td data-label="CV adapté">91/100</td></tr>
              </tbody>
            </table>
            <p>Ce qui a changé entre les deux versions&nbsp;:</p>
            <ul>
              <li>Le titre «&nbsp;Chargée de communication&nbsp;» devient «&nbsp;Chargée de marketing digital&nbsp;».</li>
              <li>Le résumé cite les missions de l&apos;offre que Camille a réellement faites&nbsp;: réseaux sociaux, emailing, suivi dans Google Analytics.</li>
              <li>Les puces commencent par un verbe d&apos;action et deux d&apos;entre elles sont chiffrées (budget, nombre de contacts).</li>
              <li>Les compétences reprennent les outils de l&apos;annonce que Camille maîtrise (Google Analytics, Meta Ads, SEO).</li>
            </ul>
            <p>Le titre ne monte qu&apos;à 67&nbsp;: Camille n&apos;a pas recopié l&apos;intitulé exact, et c&apos;est un choix défendable. Le score n&apos;est pas un objectif en soi&nbsp;: il ne faut jamais ajouter une compétence que tu n&apos;as pas pour gagner des points.</p>
          </>
        ),
      },
      {
        icon: 'alert',
        heading: "Ce que le score ne mesure pas",
        answer: (
          <>
            Le score AxeL Job n&apos;est pas la note d&apos;un vrai ATS. Workday, Taleo ou Teamtailor ont chacun leur propre lecture des CV, et le recruteur choisit lui-même ses filtres. Un score élevé augmente tes chances d&apos;être bien lu et bien trouvé&nbsp;; il ne garantit pas un entretien.
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Pas de jugement humain.</strong> Le score ne voit pas si tes réalisations sont convaincantes, si ton parcours est cohérent ou si ta candidature arrive au bon moment.</li>
              <li><strong>Pas de synonymes.</strong> Il reconnaît les formes proches d&apos;un mot (pluriel, terminaison), pas les synonymes&nbsp;: «&nbsp;gestion de projet&nbsp;» et «&nbsp;pilotage de projet&nbsp;» sont deux expressions différentes.</li>
              <li><strong>Des mots-clés extraits automatiquement.</strong> L&apos;extraction peut retenir des mots peu utiles ou en rater un important. Relis toujours l&apos;annonce toi-même.</li>
              <li><strong>Un barème qui évolue.</strong> Les règles sont versionnées&nbsp;: un même CV peut changer de score après une mise à jour du barème.</li>
              <li><strong>Pas de lecture de ton fichier final.</strong> Le score de lisibilité note la mise en page dans l&apos;éditeur. Exporte un PDF à texte sélectionnable (c&apos;est ce que fait AxeL Job) et vérifie la consigne de l&apos;annonce&nbsp;: si elle demande un fichier Word, exporte en DOCX.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'clock',
        heading: "Comment t'en servir",
        answer: (
          <>
            Sers-toi du score comme d&apos;une liste de contrôle, pas comme d&apos;une note à maximiser. Corrige d&apos;abord ce qui bloque la lecture (tableau, colonnes, informations absentes), puis rapproche ton vocabulaire de celui de l&apos;annonce, sans rien inventer.
          </>
        ),
        body: (
          <>
            <ol>
              <li>Adapte ton CV à l&apos;annonce et regarde le score avant et après.</li>
              <li>Ouvre le détail&nbsp;: un critère faible t&apos;indique où agir (titre, compétences, résumé).</li>
              <li>Vérifie que chaque mot-clé ajouté correspond à quelque chose que tu sais faire et que tu peux raconter en entretien.</li>
              <li>Relis le CV comme un recruteur&nbsp;: il doit rester clair et honnête. Pour la méthode complète, lis aussi le guide <a href="/cv-adapte-chaque-offre">CV adapté à chaque offre</a>.</li>
            </ol>
          </>
        ),
      },
    ],
  },
  'a-propos': {
    prose: true,
    kicker: 'À propos',
    title: "À propos d'AxeL Job",
    highlight: 'AxeL Job',
    lead: "AxeL Job est un outil web qui adapte ton CV à chaque offre d'emploi avec l'IA. Il est édité par AXEL PROJECT, une société française. Les guides du site sont écrits par l'équipe AxeL Job.",
    sections: [
      {
        icon: 'document',
        heading: 'Ce que fait AxeL Job',
        answer: "AxeL Job part de ton CV et du texte d'une annonce. L'IA adapte le titre, le résumé, les mots-clés et la mise en avant de tes expériences pour coller à l'offre, puis calcule un score ATS.",
        body: <p>Tu peux aussi suivre tes candidatures et exporter ton CV en PDF, ou en Word si l&apos;annonce le demande. L&apos;offre Gratuit comprend 3 adaptations de CV, sans carte bancaire. L&apos;offre Pro coûte 10&nbsp;€ par mois.</p>,
      },
      {
        icon: 'briefcase',
        heading: 'La société AXEL PROJECT',
        answer: 'AxeL Job est édité par AXEL PROJECT, société par actions simplifiée (SAS) immatriculée au RCS de Nanterre sous le numéro 989\u00a0841\u00a0911. Son siège est au 5 rue des Iris, 92160 Antony.',
        body: <p>Le détail figure dans les <a href="/mentions-legales">mentions légales</a>. Le site de la société est <a href="https://axelproject.fr" rel="noopener noreferrer">axelproject.fr</a>.</p>,
      },
      {
        icon: 'checklist',
        heading: 'Qui écrit les guides',
        answer: "Les guides du site (ATS, modèles de CV, guide CV, erreurs à éviter, CV par métier, CV adapté à chaque offre et FAQ) sont écrits et relus par l'équipe AxeL Job, celle qui conçoit l'outil. Ils sont signés «\u00a0l'équipe AxeL Job\u00a0».",
        body: (
          <>
            <p>Chaque chiffre renvoie à sa source (étude, enquête ou rapport), avec un lien vers le document d&apos;origine. Quand une étude porte sur un autre pays que la France ou sur un public particulier, le guide le précise. La date «&nbsp;Mis à jour le&nbsp;», en haut de chaque guide, indique sa dernière révision.</p>
            <p>Une question, ou une erreur repérée dans un guide&nbsp;? Écris à <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
          </>
        ),
      },
    ],
  },
  'ats-en-france': {
    prose: true,
    kicker: landingText.footerAtsFrance,
    title: "Les ATS utilisés en France",
    highlight: 'France',
    lead: (
      <>
        En France, tes candidatures passent souvent par un ATS, le logiciel qui reçoit et trie les CV&nbsp;: des éditeurs internationaux comme Workday, Oracle Taleo, SmartRecruiters, Teamtailor ou Greenhouse, et des solutions françaises comme Welcome to the Jungle ou Cegid. Les guides d&apos;aide des éditeurs le confirment, Greenhouse en tête&nbsp;: un CV en image, en colonnes ou avec ses coordonnées dans l&apos;en-tête se lit mal. Un CV simple, en PDF à texte sélectionnable, reste le choix le plus sûr, sauf si l&apos;annonce demande un fichier Word.
      </>
    ),
    sections: [
      {
        icon: 'briefcase',
        heading: "Les principaux ATS présents en France",
        answer: (
          <>
            Tu ne choisis pas l&apos;ATS&nbsp;: c&apos;est l&apos;entreprise qui l&apos;a installé. Tu peux souvent le reconnaître à l&apos;adresse de la page de candidature (myworkdayjobs.com, taleo.net, smartrecruiters.com, teamtailor.com…). Voici les plus visibles en France, avec ce que l&apos;on peut vérifier de leur présence.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">ATS</th><th scope="col">Éditeur</th><th scope="col">Présence en France (sources)</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Workday</th><td data-label="Éditeur">Workday, suite RH complète dont un module de recrutement</td><td data-label="Présence en France (sources)">Bureau à Paris depuis 2013&nbsp;; l&apos;éditeur cite des clients français de sa suite RH comme Club Med, Doctolib ou Pernod Ricard (<Out href="https://fr-fr.newsroom.workday.com/2024-04-04-Workday-Sees-Continued-Momentum-in-France-As-Customers-Seek-to-Unlock-the-Power-of-Responsible-AI">Workday</Out>, 2024).</td></tr>
                <tr><th scope="row">Oracle Taleo / Oracle Recruiting</th><td data-label="Éditeur">Oracle</td><td data-label="Présence en France (sources)">Page officielle en français, qui invite les clients de Taleo à passer à Oracle Recruiting (<Out href="https://www.oracle.com/fr/human-capital-management/taleo/taleo-to-oracle-recruiting/">Oracle</Out>).</td></tr>
                <tr><th scope="row">SmartRecruiters</th><td data-label="Éditeur">SmartRecruiters (siège à San Francisco)</td><td data-label="Présence en France (sources)">Bureau à Paris (<Out href="https://www.smartrecruiters.com/fr/about-us/">SmartRecruiters</Out>)&nbsp;; clients français présentés par l&apos;éditeur, comme ALTEN (<Out href="https://www.smartrecruiters.com/success/customer/alten-ameliore-performance-recrutement-et-experience-candidat/">témoignage</Out>) ou SMCP.</td></tr>
                <tr><th scope="row">Teamtailor</th><td data-label="Éditeur">Teamtailor (Suède)</td><td data-label="Présence en France (sources)">Site en français et témoignages de clients français, dont KparK et Five Guys (<Out href="https://teamtailor.com/fr/content-hub/hero-story">Teamtailor</Out>).</td></tr>
                <tr><th scope="row">Greenhouse</th><td data-label="Éditeur">Greenhouse</td><td data-label="Présence en France (sources)">Plus de 7&nbsp;500 entreprises clientes selon l&apos;éditeur (<Out href="https://www.greenhouse.com/">Greenhouse</Out>). Sa présence en France est peu documentée.</td></tr>
                <tr><th scope="row">Welcome to the Jungle (Welcome ATS)</th><td data-label="Éditeur">Welcome to the Jungle (Paris, créé en 2015)</td><td data-label="Présence en France (sources)">ATS intégré à son offre recruteurs, avec des témoignages de Carrefour, L&apos;Oréal ou Sopra Steria (<Out href="https://solutions.welcometothejungle.com/fr">Welcome to the Jungle</Out>, <Out href="https://about.welcometothejungle.com/">à propos</Out>).</td></tr>
                <tr><th scope="row">Cegid HR Talent Acquisition (ex-DigitalRecruiters)</th><td data-label="Éditeur">Cegid</td><td data-label="Présence en France (sources)">DigitalRecruiters, fondé en 2015 et basé à Paris, a été racheté par Cegid en 2022 (<Out href="https://www.cegid.com/fr/presse/cegid-annonce-lacquisition-de-digitalrecruiters-une-pepite-francaise-de-la-hr-tech-qui-transforme-la-gestion-du-recrutement/">Cegid</Out>).</td></tr>
                <tr><th scope="row">Flatchr</th><td data-label="Éditeur">Flatchr</td><td data-label="Présence en France (sources)">Plus de 3&nbsp;000 recruteurs selon l&apos;éditeur (<Out href="https://www.flatchr.io/">Flatchr</Out>).</td></tr>
              </tbody>
            </table>
            <p>Les clients et les volumes cités sont ceux que les éditeurs publient eux-mêmes. Un logo sur un site ne dit pas toujours quel module l&apos;entreprise utilise.</p>
          </>
        ),
      },
      {
        icon: 'chart',
        heading: "Combien d’entreprises utilisent un ATS en France\u00a0?",
        answer: (
          <>
            Le dernier chiffre public fiable date de 2017&nbsp;: selon l&apos;<Out href="https://corporate.apec.fr/files/live/sites/corporate/files/Nos%20%C3%A9tudes/pdf/Les%20progiciels%20de%20recrutement%20en%202016%20-%20quel%20equipement%20-%20quels%20usages.pdf">Apec</Out>, 27&nbsp;% des 1&nbsp;400 entreprises interrogées étaient équipées d&apos;un logiciel de recrutement. L&apos;écart selon la taille est fort&nbsp;: 68&nbsp;% des entreprises de plus de 5&nbsp;000 salariés, contre 13&nbsp;% de celles de moins de 100 salariés.
          </>
        ),
        body: (
          <>
            <p>Ce chiffre porte sur le recrutement de cadres en 2016 et il a sûrement augmenté depuis. Nous n&apos;avons pas trouvé d&apos;étude française plus récente et vérifiable&nbsp;: méfie-toi des pourcentages qui circulent sans source.</p>
            <p>Ce qu&apos;il faut retenir&nbsp;: plus l&apos;entreprise est grande, plus il est probable que ton CV soit d&apos;abord lu par un logiciel. Dans une petite entreprise, il arrive souvent dans une boîte mail. Dans les deux cas, un CV clair sert aussi le recruteur. Pour comprendre le fonctionnement d&apos;un ATS, lis notre guide <a href="/ats">CV et ATS</a>.</p>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Ce que disent les éditeurs sur la lecture des CV",
        answer: (
          <>
            Les éditeurs le reconnaissent dans leur documentation&nbsp;: la lecture automatique des CV fait des erreurs. Greenhouse conseille aux candidats d&apos;envoyer un PDF «&nbsp;pour de meilleurs résultats&nbsp;» et liste les causes d&apos;échec&nbsp;: CV en image, tableaux, en-têtes et pieds de page, coordonnées dans une zone de texte, mise en page en colonnes.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">ATS</th><th scope="col">Ce que dit la documentation officielle</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Greenhouse</th><td data-label="Ce que dit la documentation officielle">«&nbsp;Upload a PDF for best results&nbsp;» (<Out href="https://support.greenhouse.io/hc/en-us/articles/43418495049499-MyGreenhouse-FAQ-for-Candidates">FAQ candidats</Out>). Échecs de lecture&nbsp;: fichier de plus de 2,5&nbsp;Mo, CV en image, tableaux, en-têtes et pieds de page, colonnes (<Out href="https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse">support Greenhouse</Out>).</td></tr>
                <tr><th scope="row">Workday</th><td data-label="Ce que dit la documentation officielle">Pour de meilleurs résultats, utiliser des CV sans images ni styles à base d&apos;images (<Out href="https://doc.workday.com/admin-guide/en-us/human-capital-management/recruiting/candidates/set-up-prospects-and-candidates/hdc1552497830785.html">documentation Workday</Out>).</td></tr>
                <tr><th scope="row">SmartRecruiters</th><td data-label="Ce que dit la documentation officielle">Fichiers acceptés&nbsp;: PDF, DOC(X), RTF, JPG et PNG, 2&nbsp;Mo maximum par fichier (<Out href="https://developers.smartrecruiters.com/docs/post-an-application">documentation développeurs</Out>).</td></tr>
                <tr><th scope="row">Oracle Taleo</th><td data-label="Ce que dit la documentation officielle">Les formats acceptés (Word, PDF, RTF, texte…) sont choisis par l&apos;entreprise qui configure l&apos;outil (<Out href="https://docs.oracle.com/en/cloud/saas/taleo-enterprise/22d/otrcg/c-attachment.html">documentation Oracle</Out>).</td></tr>
                <tr><th scope="row">Teamtailor</th><td data-label="Ce que dit la documentation officielle">L&apos;analyse du CV remplit automatiquement le nom, l&apos;e-mail, le téléphone et le profil LinkedIn du candidat (<Out href="https://www.teamtailor.com/en/productnews/auto-add-candidate-information-with-resume-parser/">Teamtailor</Out>).</td></tr>
              </tbody>
            </table>
            <p>En pratique, quand un formulaire se pré-remplit à partir de ton CV, relis chaque champ avant de valider&nbsp;: c&apos;est là que se voient les erreurs de lecture.</p>
          </>
        ),
      },
      {
        icon: 'alert',
        heading: "Les questions éliminatoires",
        answer: (
          <>
            Beaucoup d&apos;ATS permettent au recruteur d&apos;écarter automatiquement une candidature selon la réponse à une question du formulaire. Greenhouse parle de rejet automatique, Oracle Taleo de «&nbsp;questions de disqualification&nbsp;», et Teamtailor peut bloquer le formulaire si tu réponds «&nbsp;non&nbsp;» à une condition obligatoire.
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Greenhouse</strong>&nbsp;: un candidat peut être rejeté automatiquement selon sa réponse à une question oui/non ou à choix (<Out href="https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject">support Greenhouse</Out>).</li>
              <li><strong>Oracle Taleo</strong>&nbsp;: une question de disqualification contient les conditions minimales du poste&nbsp;; selon la réponse, le candidat continue ou il est disqualifié automatiquement (<Out href="https://docs.oracle.com/en/cloud/saas/taleo-enterprise/20d/otfru/prescreening-candidates.html">documentation Oracle</Out>).</li>
              <li><strong>Teamtailor</strong>&nbsp;: le recruteur peut exiger la réponse «&nbsp;oui&nbsp;» pour postuler (<Out href="https://support.teamtailor.com/en/articles/5187396-create-a-smooth-application-experience">support Teamtailor</Out>).</li>
            </ul>
            <p>Ces questions portent souvent sur un permis, une autorisation de travail, une disponibilité ou un diplôme. Lis-les lentement et réponds honnêtement&nbsp;: une erreur de clic peut écarter un bon CV avant toute lecture humaine.</p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "PDF ou Word\u00a0: quel format envoyer\u00a0?",
        answer: (
          <>
            Envoie un PDF, sauf si l&apos;annonce demande autre chose. La plupart des recruteurs demandent un PDF, et Greenhouse le recommande à ses candidats. Ce qui compte, c&apos;est que le texte soit sélectionnable&nbsp;: un PDF exporté depuis un outil de traitement de texte se lit bien, un scan ou une image ne se lit pas.
          </>
        ),
        body: (
          <>
            <p>Certains ATS lisent encore un peu mieux le format Word (.docx). Si l&apos;annonce ou le formulaire demande un fichier Word, envoie un DOCX. AxeL Job produit un PDF lisible par les ATS et exporte aussi ton CV en DOCX quand l&apos;annonce le demande.</p>
            <p>Avant d&apos;envoyer, fais le test simple&nbsp;: ouvre ton PDF, sélectionne tout le texte et colle-le dans un bloc-notes. Si l&apos;ordre est logique et que rien ne manque, un ATS a de bonnes chances de le lire correctement.</p>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: "Préparer un CV qui passe dans tous ces ATS",
        answer: (
          <>
            Quel que soit l&apos;ATS, les mêmes règles s&apos;appliquent&nbsp;: une colonne, des titres de section standards (Expérience, Formation, Compétences), tes coordonnées dans le corps du document et pas dans l&apos;en-tête, des dates au même format, et les mots-clés de l&apos;annonce repris là où ils sont vrais.
          </>
        ),
        body: (
          <>
            <ul>
              <li>Garde la mise en page simple&nbsp;: pas de tableau, pas de zone de texte, pas de titre en image.</li>
              <li>Mets ton nom, ton e-mail et ton téléphone en haut, dans le texte du CV.</li>
              <li>Reprends l&apos;intitulé du poste et les compétences demandées dans l&apos;annonce, sans inventer.</li>
              <li>Relis les champs pré-remplis du formulaire et les questions éliminatoires avant de valider.</li>
            </ul>
            <p>AxeL Job adapte ton CV à chaque annonce et te montre un <a href="/score-ats">score ATS</a> qui vérifie ces points. Pour le détail des erreurs de forme, vois aussi <a href="/erreurs-cv">les erreurs à éviter</a>.</p>
          </>
        ),
      },
    ],
  },
  'lettre-de-motivation': {
    prose: true,
    kicker: landingText.footerLettre,
    title: "Lettre de motivation en 2026 : utile ou non ?",
    highlight: 'utile',
    lead: (
      <>
        Oui, souvent&nbsp;: en 2025, la moitié des entreprises qui ont recruté un cadre ont demandé au moins une fois une lettre de motivation, contre près de 70&nbsp;% jusqu&apos;en 2021, selon l&apos;<Out href="https://www.banquedesterritoires.fr/sites/default/files/2026-05/210526%20-%20Etude%20Apec%20-%20Pratiques%20de%20recrutement%202026.pdf">Apec</Out> (2026). Elle n&apos;est plus systématique, mais quand l&apos;annonce la demande, quand tu postules sans annonce ou en alternance, elle compte. Fais-la courte (une page), écrite pour cette entreprise, et sans recopier ton CV.
      </>
    ),
    sections: [
      {
        icon: 'chart',
        heading: "Ce que disent les chiffres",
        answer: (
          <>
            La lettre recule mais ne disparaît pas. L&apos;enquête de l&apos;<Out href="https://www.banquedesterritoires.fr/sites/default/files/2026-05/210526%20-%20Etude%20Apec%20-%20Pratiques%20de%20recrutement%202026.pdf">Apec</Out> auprès de 1&nbsp;150 entreprises montre que la demande, après une forte baisse entre 2021 et 2023, «&nbsp;ne varie plus depuis trois ans&nbsp;». Elle reste plus fréquente dans les services (62&nbsp;% des entreprises) que dans le commerce (40&nbsp;%).
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Constat</th><th scope="col">Chiffre</th><th scope="col">Source</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Entreprises qui ont demandé au moins une fois une lettre pour un poste de cadre en 2025</th><td data-label="Chiffre">La moitié (près de 70&nbsp;% jusqu&apos;en 2021)</td><td data-label="Source"><Out href="https://www.banquedesterritoires.fr/sites/default/files/2026-05/210526%20-%20Etude%20Apec%20-%20Pratiques%20de%20recrutement%202026.pdf">Apec</Out>, 2026, 1&nbsp;150 entreprises, France</td></tr>
                <tr><th scope="row">Entreprises qui ont utilisé un entretien téléphonique de présélection</th><td data-label="Chiffre">71&nbsp;%</td><td data-label="Source"><Out href="https://www.banquedesterritoires.fr/sites/default/files/2026-05/210526%20-%20Etude%20Apec%20-%20Pratiques%20de%20recrutement%202026.pdf">Apec</Out>, 2026</td></tr>
                <tr><th scope="row">Rappels pour entretien avec une lettre adaptée au poste, par rapport à une candidature sans lettre</th><td data-label="Chiffre">+53&nbsp;%</td><td data-label="Source"><Out href="https://resumego.net/research/cover-letters">ResumeGo</Out>, 7&nbsp;287 candidatures tests, 2019-2020</td></tr>
                <tr><th scope="row">Recruteurs qui lisent la plupart des lettres reçues</th><td data-label="Chiffre">83&nbsp;%</td><td data-label="Source"><Out href="https://resumegenius.com/blog/cover-letter-help/cover-letter-statistics">Resume Genius</Out>, 625 recruteurs américains, 2022-2023</td></tr>
              </tbody>
            </table>
            <p>Les chiffres de l&apos;Apec portent sur le recrutement de cadres dans les entreprises de 10 salariés et plus. Les deux études américaines ne valent pas directement pour la France, mais elles vont dans le même sens&nbsp;: une lettre <strong>adaptée</strong> aide, une lettre générique beaucoup moins.</p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "Quand écrire une lettre de motivation",
        answer: (
          <>
            Écris une lettre quand l&apos;annonce ou le formulaire la demande, quand tu postules sans annonce et quand tu cherches une alternance. Dans les autres cas, elle reste un plus si elle apporte quelque chose que ton CV ne dit pas.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Situation</th><th scope="col">Lettre&nbsp;?</th><th scope="col">Ce qu&apos;elle doit faire</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">L&apos;annonce la demande</th><td data-label="Lettre&nbsp;?">Oui, obligatoire</td><td data-label="Ce qu&apos;elle doit faire">Sans elle, ta candidature peut être jugée incomplète.</td></tr>
                <tr><th scope="row">Le formulaire propose un champ facultatif</th><td data-label="Lettre&nbsp;?">Oui, courte</td><td data-label="Ce qu&apos;elle doit faire">Montrer en quelques lignes pourquoi ce poste et cette entreprise.</td></tr>
                <tr><th scope="row">Candidature spontanée</th><td data-label="Lettre&nbsp;?">Oui</td><td data-label="Ce qu&apos;elle doit faire">Relier ta candidature à l&apos;entreprise et dire quel poste tu vises (<Out href="https://www.cidj.com/travailler/decrocher-un-emploi/comment-rediger-une-lettre-de-motivation">CIDJ</Out>, <Out href="https://www.afpa.fr/actualites/alternance-redigez-une-lettre-de-motivation-qui-vous-fera-decrocher-le-job-%C2%A0">Afpa</Out>).</td></tr>
                <tr><th scope="row">Alternance</th><td data-label="Lettre&nbsp;?">Oui</td><td data-label="Ce qu&apos;elle doit faire">Indiquer vite le type de contrat, la date de début et le rythme école-entreprise (<Out href="https://www.afpa.fr/actualites/alternance-redigez-une-lettre-de-motivation-qui-vous-fera-decrocher-le-job-%C2%A0">Afpa</Out>). Pour les alternances du supérieur, la majorité des recruteurs demandent une lettre et la lisent (77&nbsp;%, <Out href="https://corporate.apec.fr/files/live/sites/corporate/files/Nos%20etudes/PDF/Etude%20Apec%20-%20Rechercher%20son%20alternance%20dans%20le%20superieur.pdf">Apec</Out>, 2025).</td></tr>
                <tr><th scope="row">Reconversion</th><td data-label="Lettre&nbsp;?">Oui, conseillé</td><td data-label="Ce qu&apos;elle doit faire">Expliquer le changement de cap, que le CV seul ne raconte pas. Voir notre guide <a href="/cv-reconversion-sans-experience">CV de reconversion</a>.</td></tr>
                <tr><th scope="row">Candidature «&nbsp;en un clic&nbsp;» sans champ lettre</th><td data-label="Lettre&nbsp;?">Non</td><td data-label="Ce qu&apos;elle doit faire">Soigne plutôt le résumé en haut de ton CV.</td></tr>
              </tbody>
            </table>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Comment l'écrire en 2026",
        answer: (
          <>
            Une bonne lettre tient sur une page, en trois ou quatre paragraphes (<Out href="https://www.onisep.fr/cap-vers-l-emploi/Recherche-d-emploi/la-lettre-de-motivation-les-regles-de-base">Onisep</Out>), et ne paraphrase pas ton CV (<Out href="https://www.francetravail.fr/candidat/vos-recherches/preparer-votre-candidature/cv-lettre-de-motivation-e-mail/10-astuces-pour-ecrire-votre-let.html">France Travail</Out>). Elle répond à une question&nbsp;: pourquoi toi, pour ce poste, dans cette entreprise.
          </>
        ),
        body: (
          <>
            <ol>
              <li><strong>L&apos;entreprise</strong>&nbsp;: ce que tu as compris de son besoin, à partir de l&apos;annonce ou de son actualité.</li>
              <li><strong>Toi</strong>&nbsp;: deux ou trois réalisations qui répondent à ce besoin, avec un résultat concret.</li>
              <li><strong>La suite</strong>&nbsp;: ce que tu apporterais et ta demande d&apos;entretien.</li>
            </ol>
            <ul>
              <li>Pars d&apos;une page blanche pour chaque candidature, comme le recommande <Out href="https://www.francetravail.fr/candidat/vos-recherches/preparer-votre-candidature/cv-lettre-de-motivation-e-mail/10-astuces-pour-ecrire-votre-let.html">France Travail</Out>.</li>
              <li>Écris au présent et au futur&nbsp;: France Travail conseille de bannir le conditionnel.</li>
              <li>Reprends deux ou trois mots-clés de l&apos;annonce, là où ils sont vrais.</li>
              <li>Fais relire ta lettre par quelqu&apos;un d&apos;autre (<Out href="https://www.onisep.fr/cap-vers-l-emploi/Recherche-d-emploi/la-lettre-de-motivation-les-regles-de-base">Onisep</Out>).</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: "Et l'IA dans tout ça\u00a0?",
        answer: (
          <>
            L&apos;IA est déjà très utilisée pour écrire des lettres&nbsp;: selon l&apos;<Out href="https://www.banquedesterritoires.fr/sites/default/files/2026-05/210526%20-%20Etude%20Apec%20-%20Cadres%20et%20IA.pdf">Apec</Out> (2026), 31&nbsp;% des cadres en recherche récente ont utilisé une IA générative, contre 15&nbsp;% fin 2024, notamment pour rédiger leur lettre. Les recruteurs le remarquent&nbsp;: 81&nbsp;% des managers interrogés par <Out href="https://resumegenius.com/blog/job-hunting/hiring-trends-report-2026">Resume Genius</Out> aux États-Unis (2026) ont déjà vu des candidatures écrites avec l&apos;IA.
          </>
        ),
        body: (
          <>
            <p>Le risque n&apos;est pas l&apos;IA en elle-même, c&apos;est la lettre générique. Le <Out href="https://www.cidj.com/travailler/decrocher-un-emploi/comment-rediger-une-lettre-de-motivation">CIDJ</Out> et l&apos;<Out href="https://www.onisep.fr/cap-vers-l-emploi/Recherche-d-emploi/la-lettre-de-motivation-les-regles-de-base">Onisep</Out> mettent en garde contre le copier-coller d&apos;un modèle ou d&apos;une IA. Une méthode simple&nbsp;:</p>
            <ul>
              <li>Laisse l&apos;IA proposer une structure et un premier jet à partir de l&apos;annonce et de ton CV.</li>
              <li>Remplace chaque phrase vague par un fait à toi&nbsp;: un projet, un chiffre, une raison précise de viser cette entreprise.</li>
              <li>Supprime ce que tu ne dirais pas à l&apos;oral en entretien.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'clock',
        heading: "La lettre de motivation avec AxeL Job",
        answer: (
          <>
            Avec l&apos;offre Pro d&apos;AxeL Job (10&nbsp;€ par mois), tu génères une lettre de motivation à partir de ton CV et de l&apos;annonce, dans la même candidature que ton CV adapté. Tu la relis et tu la personnalises avant de l&apos;envoyer.
          </>
        ),
        body: (
          <>
            <p>L&apos;offre gratuite comprend 3 adaptations de CV, sans carte bancaire&nbsp;; la lettre de motivation est réservée à l&apos;offre Pro. Dans les deux cas, garde la même règle&nbsp;: une lettre par entreprise, une page, des faits vérifiables. Pour le CV qui l&apos;accompagne, lis aussi <a href="/cv-adapte-chaque-offre">CV adapté à chaque offre</a>.</p>
          </>
        ),
      },
    ],
  },
  'cv-reconversion-sans-experience': {
    prose: true,
    kicker: landingText.footerReconversion,
    title: "CV de reconversion et CV sans expérience",
    highlight: 'reconversion',
    lead: (
      <>
        Quand ton expérience ne correspond pas au poste visé, ton CV doit montrer ce que tu sais faire plutôt que ce que tu as été&nbsp;: un titre tourné vers le métier visé, une accroche qui explique ton projet, puis tes compétences prouvées par des exemples (stages, jobs, projets, bénévolat, formation). France Travail recommande un CV thématique, centré sur les compétences transférables, pour la reconversion et les jeunes diplômés. Garde quand même tes expériences datées&nbsp;: recruteurs et ATS les cherchent.
      </>
    ),
    sections: [
      {
        icon: 'chart',
        heading: "Deux situations, un même problème",
        answer: (
          <>
            Que tu changes de métier ou que tu débutes, le recruteur cherche la même chose&nbsp;: la preuve que tu peux tenir le poste. Le manque d&apos;expérience est le premier obstacle cité par les jeunes diplômés d&apos;un bac+5 (79&nbsp;%) dans l&apos;étude de l&apos;<Out href="https://corporate.apec.fr/home/nos-etudes/toutes-nos-etudes/jeunes-diplome-es-d&apos;un-bac-5-une-insertion-plus-difficile-et-au-prix-de-concessions-importantes.html">Apec</Out> publiée en novembre 2025.
          </>
        ),
        body: (
          <>
            <p>La reconversion n&apos;a rien d&apos;exceptionnel&nbsp;: 6,2&nbsp;% des actifs ont changé de métier en 2025, selon l&apos;Insee cité par <Out href="https://www.francetravail.fr/actualites/a-laffiche/2026/se-reconvertir-professionnelleme.html">France Travail</Out>. Côté débutants, la même étude de l&apos;Apec indique que 84&nbsp;% des jeunes diplômés d&apos;un bac+5 de 2024 ont jugé leur recherche d&apos;emploi difficile.</p>
            <table>
              <thead>
                <tr><th scope="col"></th><th scope="col">Reconversion</th><th scope="col">Sans expérience (étudiant, alternance)</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Ce que tu as</th><td data-label="Reconversion">Des années d&apos;expérience dans un autre domaine</td><td data-label="Sans expérience (étudiant, alternance)">Une formation, des stages, des jobs, des projets</td></tr>
                <tr><th scope="row">Ce qui manque</th><td data-label="Reconversion">Le lien avec le nouveau métier</td><td data-label="Sans expérience (étudiant, alternance)">Une expérience longue dans le métier</td></tr>
                <tr><th scope="row">Ce que le CV doit montrer</th><td data-label="Reconversion">Les compétences qui se transfèrent et la formation qui fait le pont</td><td data-label="Sans expérience (étudiant, alternance)">Les compétences acquises en formation et en dehors, et ta motivation</td></tr>
              </tbody>
            </table>
          </>
        ),
      },
      {
        icon: 'document',
        heading: "Quel format de CV choisir",
        answer: (
          <>
            France Travail réserve le CV chronologique aux profils expérimentés et recommande le CV thématique, fondé sur les compétences transférables, pour la reconversion, le retour à l&apos;emploi et les jeunes diplômés (<Out href="https://www.francetravail.fr/candidat/vos-recherches/preparer-votre-candidature/cv-lettre-de-motivation-e-mail/comment-rediger-un-cv-efficace-e.html">France Travail</Out>). Pour rester lisible par un ATS, garde ensuite une partie expériences avec des dates.
          </>
        ),
        body: (
          <>
            <p>Le bon compromis est un CV <strong>mixte</strong>&nbsp;: un bloc de compétences en haut, puis tes expériences et ta formation datées, de la plus récente à la plus ancienne. Un CV uniquement par compétences, sans dates, se lit mal par les logiciels et fait douter le recruteur. Notre guide <a href="/modeles-cv">Modèles de CV</a> compare les trois formats.</p>
            <ul>
              <li><strong>Titre</strong>&nbsp;: le métier visé, pas ton ancien poste («&nbsp;Développeuse web junior&nbsp;», pas «&nbsp;Ancienne comptable&nbsp;»).</li>
              <li><strong>Accroche</strong>&nbsp;: deux ou trois lignes sur ton projet et ce qui le rend crédible.</li>
              <li><strong>Compétences</strong>&nbsp;: trois à cinq blocs liés à l&apos;annonce, chacun prouvé par un exemple.</li>
              <li><strong>Expériences et formation</strong>&nbsp;: datées, avec des intitulés précis.</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'briefcase',
        heading: "CV de reconversion\u00a0: faire le lien",
        answer: (
          <>
            Un CV de reconversion réussi traduit ton ancien métier dans le vocabulaire du nouveau. France Travail appelle compétences transversales les savoir-faire «&nbsp;qui permettent à un salarié de muter d&apos;une profession vers une autre&nbsp;», comme le travail en équipe, le contact avec le public ou la gestion du stress (<Out href="https://www.francetravail.fr/candidat/vos-recherches/bien-vous-organiser/decouvrez-vos-competences-transv.html">France Travail</Out>).
          </>
        ),
        body: (
          <>
            <ul>
              <li>Reformule tes réalisations passées avec les mots de l&apos;annonce&nbsp;: «&nbsp;gestion des réclamations clients&nbsp;» devient une preuve de relation client pour un poste de support.</li>
              <li>Mets ta formation de reconversion en avant, avec son intitulé exact et, si elle est inscrite au <a href="#se-former-et-faire-reconnaitre-ses-competences">RNCP</a>, son niveau.</li>
              <li>Ajoute les projets réalisés pendant la formation (stage, projet tutoré, portfolio) comme de vraies expériences.</li>
              <li>Garde tes anciens postes, mais résume-les à ce qui sert le nouveau métier.</li>
            </ul>
            <p>Ta lettre de motivation est l&apos;endroit pour raconter le changement de cap&nbsp;: voir notre guide <a href="/lettre-de-motivation">Lettre de motivation en 2026</a>.</p>
          </>
        ),
      },
      {
        icon: 'checklist',
        heading: "CV sans expérience\u00a0: ce qui compte vraiment",
        answer: (
          <>
            Sans expérience, tout ce que tu as fait compte. Le CIDJ conseille de lister tes activités scolaires et extrascolaires, et rappelle que «&nbsp;tous vos petits boulots ou services rendus ont leur place dans votre CV&nbsp;» (<Out href="https://www.cidj.com/travailler/denicher-un-stage/comment-faire-son-cv-quand-on-n-a-pas-d-experience">CIDJ</Out>, 2025).
          </>
        ),
        body: (
          <>
            <ul>
              <li><strong>Formation en premier</strong>&nbsp;: diplôme préparé, établissement, matières ou projets en lien avec le poste.</li>
              <li><strong>Stages, jobs étudiants, missions</strong>&nbsp;: avec ce que tu as fait et un résultat, même modeste.</li>
              <li><strong>Projets et bénévolat</strong>&nbsp;: une association, un projet de groupe, un site, une compétition. Ils montrent ton implication.</li>
              <li><strong>Compétences</strong>&nbsp;: techniques (logiciels, langues) et comportementales, chacune reliée à un exemple.</li>
              <li><strong>Certifications</strong>&nbsp;: BAFA, premiers secours, permis, certifications en langues, avec leur date.</li>
              <li><strong>Une page</strong>, un titre lié au poste visé, une adresse e-mail sérieuse, et une relecture (<Out href="https://www.cidj.com/travailler/denicher-un-stage/comment-faire-son-cv-quand-on-n-a-pas-d-experience">CIDJ</Out>).</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'clock',
        heading: "CV d'alternance\u00a0: les points à ne pas oublier",
        answer: (
          <>
            En alternance, les entreprises regardent surtout ta motivation et ton savoir-être&nbsp;: dans l&apos;étude de l&apos;<Out href="https://corporate.apec.fr/files/live/sites/corporate/files/Nos%20etudes/PDF/Etude%20Apec%20-%20Rechercher%20son%20alternance%20dans%20le%20superieur.pdf">Apec</Out> (2025) sur l&apos;alternance dans le supérieur, 99&nbsp;% jugent importants la motivation et l&apos;intérêt pour le poste, 97&nbsp;% les compétences comportementales et 86&nbsp;% les compétences techniques.
          </>
        ),
        body: (
          <>
            <ul>
              <li>Indique dans le titre ou l&apos;accroche le contrat recherché, le diplôme préparé, la date de début et le rythme école-entreprise.</li>
              <li>Vérifie que tu es dans les conditions d&apos;âge&nbsp;: de 16 à 29 ans révolus pour un contrat d&apos;apprentissage, avec des exceptions (<Out href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2918">Service-Public.fr</Out>)&nbsp;; le contrat de professionnalisation est aussi ouvert aux demandeurs d&apos;emploi d&apos;au moins 26 ans (<Out href="https://www.service-public.gouv.fr/particuliers/vosdroits/F15478">Service-Public.fr</Out>).</li>
              <li>Prépare une lettre de motivation&nbsp;: selon la même étude de l&apos;Apec, la majorité des recruteurs d&apos;alternants la demandent et la lisent (77&nbsp;%).</li>
              <li>Adapte ton CV à chaque entreprise&nbsp;: l&apos;Apec note qu&apos;un CV et une lettre sur mesure «&nbsp;font la différence lors de la présélection&nbsp;».</li>
            </ul>
          </>
        ),
      },
      {
        icon: 'sparkles',
        heading: "Se former et faire reconnaître ses compétences",
        answer: (
          <>
            En reconversion, une certification reconnue rassure le recruteur. Plusieurs dispositifs publics existent, et ils ont leur place sur ton CV une fois obtenus ou en cours.
          </>
        ),
        body: (
          <>
            <table>
              <thead>
                <tr><th scope="col">Dispositif</th><th scope="col">À quoi il sert</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">Bilan de compétences</th><td data-label="À quoi il sert">Analyser tes compétences professionnelles et personnelles pour définir ton projet, en 24 heures maximum (<Out href="https://www.moncompteformation.gouv.fr/espace-public/tout-savoir-sur-le-bilan-de-competences">Mon Compte Formation</Out>).</td></tr>
                <tr><th scope="row">CPF</th><td data-label="À quoi il sert">Financer une formation&nbsp;: le compte est utilisable tout au long de ta vie active (<Out href="https://www.service-public.gouv.fr/particuliers/vosdroits/F10705">Service-Public.fr</Out>).</td></tr>
                <tr><th scope="row">VAE</th><td data-label="À quoi il sert">Faire reconnaître ton expérience, professionnelle ou non, par une certification (<Out href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2401">Service-Public.fr</Out>).</td></tr>
                <tr><th scope="row">Projet de transition professionnelle (PTP)</th><td data-label="À quoi il sert">T&apos;absenter de ton poste de salarié pour suivre une formation certifiante (<Out href="https://www.service-public.gouv.fr/particuliers/vosdroits/F14018">Service-Public.fr</Out>).</td></tr>
                <tr><th scope="row">Certification RNCP</th><td data-label="À quoi il sert">Un titre ou diplôme enregistré par France Compétences, qui atteste des compétences nécessaires à un métier (<Out href="https://www.francecompetences.fr/fiche/certifications-le-role-de-france-competences/">France Compétences</Out>).</td></tr>
              </tbody>
            </table>
            <p>Sur le CV, écris l&apos;intitulé exact de la certification, l&apos;organisme et l&apos;année, ou «&nbsp;en cours&nbsp;» avec la date de fin prévue. AxeL Job adapte ensuite ton CV à chaque annonce&nbsp;: titre, accroche et compétences reprennent le vocabulaire du métier visé, à partir de ce que tu as vraiment fait.</p>
          </>
        ),
      },
    ],
  },
};

const ARTICLE_SIGNUP_IDS = {
  'modeles-cv': 'modeles-cta-signup',
  'guide-cv': 'guide-cta-signup',
  'erreurs-cv': 'erreurs-cta-signup',
  'cv-par-metier': 'metier-cta-signup',
  'cv-adapte-chaque-offre': 'adapte-cta-signup',
  'score-ats': 'scoreats-cta-signup',
  'a-propos': 'about-cta-signup',
  'ats-en-france': 'atsfrance-cta-signup',
  'lettre-de-motivation': 'lettre-cta-signup',
  'cv-reconversion-sans-experience': 'reconversion-cta-signup',
};

export default function ArticlesPages({ slug }) {
  const article = ARTICLES[slug];
  if (!article) return null;

  return (
    <ArticleLayout
      page={slug}
      kicker={article.kicker}
      title={article.title}
      highlight={article.highlight}
      lead={article.lead}
      sections={article.sections}
      prose={article.prose}
      signupId={ARTICLE_SIGNUP_IDS[slug]}
    />
  );
}
