/**
 * Questions / réponses de la FAQ : source unique de la page /faq (FaqPage.jsx, public/faq.html)
 * et de la section FAQ de la landing (LandingPage.jsx, index.html).
 *
 * Une réponse = liste de paragraphes ; un paragraphe = liste de morceaux :
 *   - une chaîne : texte brut ;
 *   - { href, text } : lien vers une source externe ;
 *   - { strong } : texte en gras.
 * Les espaces insécables (U+00A0) précèdent « ? ! : ; » et « % » comme partout ailleurs sur le site.
 */
import { ARTICLE_SOURCE_URLS as U } from './articleSources.js';

const src = (href, text) => ({ href, text });

export const FAQ_ITEMS = [
  {
    q: "Pourquoi mon CV ne passe pas si j'ai les bonnes compétences\u00a0?",
    slug: 'cv-bonnes-competences',
    a: [
      [
        "Selon l'étude «\u00a0",
        src(U.HBS_HIDDEN_WORKERS, 'Hidden Workers: Untapped Talent'),
        "\u00a0» (Harvard Business School et Accenture, 2021), 88\u00a0% des employeurs interrogés reconnaissent que leur système de recrutement écarte des candidats hautement qualifiés, capables de faire le travail, parce qu'ils ne correspondent pas exactement aux critères de l'offre d'emploi. L'étude met en cause le filtrage automatique des candidatures. Pour limiter ce risque, reprends dans ton CV les termes exacts de l'offre.",
      ],
    ],
  },
  {
    q: 'Est-ce que le format PDF est problématique\u00a0?',
    slug: 'format-pdf-problematique',
    a: [
      [
        "Non, si le PDF est bien construit. La plupart des recruteurs demandent un PDF, et un ATS le lit sans problème quand son texte est sélectionnable, sur une seule colonne, avec des titres standards (Expérience, Formation, Compétences). C'est le PDF que génère AxeL Job. Pour vérifier un PDF, ",
        src(U.EDLIGO_1000_CV, 'EDLIGO'),
        " conseille d'en sélectionner et copier le texte\u00a0: il doit ressortir dans le bon ordre. Certains ATS lisent encore mieux le DOCX\u00a0: si l'annonce demande un fichier Word, AxeL Job exporte aussi ton CV en DOCX.",
      ],
    ],
  },
  {
    q: 'Est-ce que je dois adapter mon CV à chaque offre\u00a0?',
    slug: 'adapter-cv-chaque-offre',
    a: [
      [
        "Oui. Selon le rapport ",
        src(U.JOBSCAN_STATE_2025, 'Jobscan'),
        " «\u00a0State of the Job Search\u00a0» (2025), qui porte sur plus de 2,5 millions de candidatures, les candidats dont le CV reprend l'intitulé du poste de l'offre ont un taux d'entretien 10,6 fois plus élevé. Dans le même rapport, 55,3\u00a0% des 384 recruteurs interrogés disent apprécier les CV adaptés à l'offre.",
      ],
    ],
  },
  {
    q: "Puis-je utiliser l'IA pour rédiger mon CV\u00a0?",
    slug: 'ia-rediger-cv',
    a: [
      [
        "Oui, si le contenu reste exact. Une étude ",
        src(U.MIT_SLOAN_AI_RESUME, 'MIT Sloan'),
        " montre que les candidats ayant bénéficié d'une assistance algorithmique pour rédiger leur CV sont 8\u00a0% plus susceptibles d'être embauchés et reçoivent 7,8\u00a0% d'offres supplémentaires.",
      ],
      [
        { strong: "Note de contexte sur l'étude MIT\u00a0:" },
        " elle porte sur une plateforme de travail en ligne, avec une majorité de candidats non-anglophones. L'assistance portait sur l'orthographe et la grammaire, pas sur la personnalisation à une offre - les résultats sont pertinents, mais à lire dans ce contexte. ",
        src(U.MIT_SLOAN_AI_RESUME, 'MIT Sloan'),
      ],
    ],
  },
  {
    q: 'Mon CV doit faire combien de pages\u00a0?',
    slug: 'nombre-pages-cv',
    a: [
      [
        "Selon le Hiring Trends Survey 2024 de ",
        src(U.RESUME_GENIUS_HIRING_2024, 'Resume Genius'),
        " (625 recruteurs interrogés aux États-Unis), 54\u00a0% des recruteurs s'attendent à recevoir un CV de deux pages. En France, une page reste souvent la norme pour les profils juniors.",
      ],
    ],
  },
  {
    q: "Est-ce que les fautes d'orthographe sont vraiment éliminatoires\u00a0?",
    slug: 'fautes-orthographe',
    a: [
      [
        "Elles pèsent lourd. Selon le Hiring Trends Survey 2024 de ",
        src(U.RESUME_GENIUS_HIRING_2024, 'Resume Genius'),
        " (625 recruteurs interrogés aux États-Unis), 42\u00a0% des recruteurs disent que les fautes de frappe les rendent moins enclins à recruter un candidat. L'étude ",
        src(U.MIT_SLOAN_AI_RESUME, 'MIT Sloan'),
        " est encore plus précise\u00a0: les candidats avec plus de 99\u00a0% de mots correctement orthographiés sont embauchés près de 3 fois plus souvent dans leur premier mois que ceux en dessous de 90\u00a0% - qui n'ont que 3\u00a0% de chances d'être recrutés sur la même période.",
      ],
    ],
  },
];

/** Questions reprises sur la landing (les 5 réponses courtes ; la plus longue reste sur /faq). */
export const LANDING_FAQ_SLUGS = [
  'cv-bonnes-competences',
  'format-pdf-problematique',
  'adapter-cv-chaque-offre',
  'nombre-pages-cv',
  'fautes-orthographe',
];

export const LANDING_FAQ_ITEMS = LANDING_FAQ_SLUGS.map((slug) => FAQ_ITEMS.find((item) => item.slug === slug));

/** Tous les textes affichés par ces questions (utilisé par le test de miroir index.html / React). */
export function faqStrings(items) {
  return items.flatMap((item) => [
    item.q,
    ...item.a.flatMap((paragraph) =>
      paragraph.map((part) => (typeof part === 'string' ? part : part.text ?? part.strong)),
    ),
  ]);
}
