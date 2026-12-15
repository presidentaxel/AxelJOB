# AXE-1322 — Spike : afficher les offres des plateformes d'emploi

> Spike Linear : [AXE-1322](https://linear.app/axel-project/issue/AXE-1322/spike-afficher-les-offres-des-plateformes-demploi-selon-les-criteres)
> Date : 2026-12-13. Sources consultées à cette date, à revérifier avant de développer.

## Verdict

**Aucune plateforme ne peut être branchée aujourd'hui sans un accord préalable.** AxeL Job est un produit payant :

- **France Travail** est le meilleur candidat (offres françaises, pas de coût connu), mais son API est annoncée comme temporairement retirée du portail et l'accès se demande.
- **Adzuna** demande un contrat de licence pour tout produit qui génère des revenus.
- **La bonne alternance** est réservée aux usages non lucratifs.
- **Indeed, LinkedIn, Welcome to the Jungle, JobTeaser** : pas d'API de lecture des offres ouverte à un produit comme le nôtre.

Recommandation : envoyer les deux demandes (France Travail et Adzuna) et, en attendant, proposer des liens de recherche pré-remplis.

## Plateformes

| Plateforme | Accès | Produit payant ? | Coût | Décision |
|---|---|---|---|---|
| France Travail, API Offres d'emploi | Restreint. Retrait temporaire annoncé, sans date | Accès « sous condition » pour les entreprises, licence à lire | Non indiqué dans la source officielle (présentée comme gratuite par des sources tierces) | **Retenue, sous réserve d'accord** |
| Adzuna | Clé en libre-service pour essai | Oui, **avec contrat de licence** | Sur devis, non public | **Retenue en second, sous réserve de devis** |
| La bonne alternance | Compte | **Non** (usage non lucratif) | Gratuit | Écartée, sauf accord écrit |
| Indeed | Partenaires seulement | Accord à négocier | Inconnu | Écartée |
| LinkedIn | API réservée aux partenaires, pour publier des offres | Non | — | Écartée |
| Welcome to the Jungle | API destinée aux employeurs | Sur accord | Inconnu | Écartée |
| JobTeaser | Pas d'API publique trouvée | — | — | Écartée |

Le scraping (y compris par des prestataires qui revendent ces offres) est écarté : contraire aux conditions des plateformes.

### France Travail

[Fiche data.gouv.fr](https://www.data.gouv.fr/dataservices/api-offres-demploi) (lue le 13/12/2026) :

- l'API « n'est actuellement plus exposée » sur francetravail.io, le temps d'une analyse de ses modalités de distribution et de réutilisation, après des usages automatisés massifs par des solutions d'IA. **La date de ce retrait n'est pas indiquée** ;
- demande d'accès par [francetravail.io/contact](https://francetravail.io/contact) ;
- limite affichée : 10 appels par seconde.

**Non vérifié** : le texte de la licence (les pages francetravail.io n'ont pas pu être lues). Des sources tierces parlent d'obligations d'afficher l'offre en entier, de citer la source et la date de mise à jour. À confirmer. Comme nous utilisons de l'IA sur les annonces, poser la question explicitement dans la demande.

### Adzuna

[Conditions d'utilisation](https://developer.adzuna.com/docs/terms_of_service) (lues le 13/12/2026) :

- essai commercial de 14 jours, qui ne permet pas de fournir un service réel ; ensuite contrat obligatoire pour tout produit générant des revenus ;
- chaque annonce doit porter la mention « Adzuna » (au moins 116 × 23 px) avec un lien ;
- quotas non publiés sur la page, visibles dans le compte.

**Non vérifié** : la qualité de la couverture en France, en particulier stages et alternances.

### Autres

- [La bonne alternance](https://api.apprentissage.beta.gouv.fr/fr/explorer/recherche-offre) : gratuite mais non lucrative, revente et facturation d'accès interdites. Elle serait la plus utile pour l'alternance : demander une dérogation coûte un e-mail.
- Indeed, LinkedIn, Welcome to the Jungle, JobTeaser : conclusion tirée surtout de sources tierces ([Indeed](https://vorplabs.com/agent-tools/indeed-api), [LinkedIn](https://jobspipe.dev/guides/linkedin-jobs-api), [Welcome to the Jungle](https://developers.welcomekit.co/jobs-api/jobs), [JobTeaser](https://apify.com/dltik/jobteaser-scraper)).

## Critères et lien avec « À postuler »

- Critères minimum : mots-clés, lieu (et rayon), type de contrat (stage, alternance, CDI).
- Une offre choisie arrive en « À postuler » sans création de CV (AXE-1319), avec sa source dans `source_offre`.
- Dédoublonner sur l'identifiant de l'offre chez la source.
- Ne pas stocker de catalogue d'offres : chercher à la demande, garder seulement les offres ajoutées (à confirmer avec chaque licence).

## Proposition de tickets

| Ticket | Points | Dépend de |
|---|---|---|
| Chore : demander l'accès France Travail (en précisant l'usage de l'IA) et un devis Adzuna ; écrire à La bonne alternance | 1 | — |
| Feat : liens de recherche pré-remplis (France Travail, Indeed, LinkedIn, Welcome to the Jungle) selon les critères, puis ajout manuel en « À postuler » | 2 | — |
| Feat : page « Offres » branchée sur France Travail (recherche, sélection, ajout en un clic) | 5 | accord France Travail |
| Feat : Adzuna comme seconde source | 3 | devis accepté |
