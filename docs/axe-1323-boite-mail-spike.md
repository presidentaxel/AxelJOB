# AXE-1323 — Spike : suivre les candidatures depuis la boîte mail

> Spike Linear : [AXE-1323](https://linear.app/axel-project/issue/AXE-1323/spike-connecter-la-boite-mail-pour-mettre-a-jour-les-candidatures)
> Date : 2026-12-13. Sources consultées à cette date, à revérifier avant de développer.

## Verdict

**Option retenue : une adresse de transfert propre à chaque compte.** Pas d'accès à la boîte, pas d'audit annuel, coût d'infrastructure quasi nul. La connexion Gmail / Outlook pourra venir ensuite si l'usage le justifie.

Dans tous les cas, **l'app propose le changement de statut et ne l'applique jamais sans confirmation**.

## Comparaison

| | Adresse de transfert | Gmail (OAuth) | Outlook (Microsoft Graph) |
|---|---|---|---|
| Accès aux mails | Seulement ceux transférés | Toute la boîte | Toute la boîte |
| Validation | Aucune | Vérification Google + audit CASA annuel | Vérification d'éditeur conseillée |
| Coût | Quasi nul | Audit : environ 500 à 6 000 $ par an selon le laboratoire et le niveau | Pas de frais de vérification |
| Effort pour l'utilisateur | Créer un filtre, ou transférer | Un clic | Un clic |
| Estimation | 5 à 8 points | 8 points, plus plusieurs semaines de validation | 5 points |

### Gmail

- La lecture des mails est un scope « restreint ». Stocker ou transmettre ces données sur un serveur impose un audit de sécurité (CASA), à refaire chaque année ([règles Google](https://developers.google.com/workspace/workspace-api-user-data-developer-policy)).
- **Coût** : aucun prix officiel. Les tarifs de laboratoires et de revendeurs vont d'environ 500 $ à 6 000 $ ([comparatif](https://www.switchlabs.dev/post/casa-tier-2-tier-3-security-review-providers-pricing-and-the-cheapest-option), [Secusy](https://www.secusy.ai/blog/google-casa-assessment-cost)). Demander un devis.
- **Délai** : environ six semaines de vérification selon une source tierce, hors audit.
- À vérifier avant de se lancer : les règles d'usage limité de Google s'appliquent au traitement des mails par une IA.

### Outlook

- Permission déléguée `Mail.Read`, disponible pour les comptes personnels et professionnels ([référence](https://learn.microsoft.com/en-us/graph/permissions-reference)).
- Sur beaucoup de comptes d'entreprise ou d'école, l'utilisateur ne peut pas consentir seul : il faut l'administrateur.

### Adresse de transfert

- Chaque compte reçoit une adresse imprévisible, par exemple `suivi-<jeton>@<sous-domaine>`.
- Réception possible avec Cloudflare Email Routing et un Worker : e-mails entrants illimités, 25 Mio par message ([tarifs](https://developers.cloudflare.com/email-service/platform/pricing/), [limites](https://developers.cloudflare.com/email-service/platform/limits/)). Le Worker appelle une route protégée du backend. Resend, déjà utilisé, ne sert ici qu'à l'envoi.
- **À vérifier** : l'usage d'un sous-domaine et d'une adresse par compte (règle « catch-all ») sur notre zone.
- **Point d'attention** (à tester) : Gmail demande de confirmer une adresse de transfert automatique par un code envoyé à cette adresse. L'app doit donc afficher ce message à l'utilisateur.

## Traitement proposé

1. Recevoir le message, l'associer au compte par le jeton.
2. Classer avec l'IA : refus, entretien, offre, autre. Le contenu du mail est une donnée non fiable : sortie limitée à ces valeurs, aucun lien suivi, aucune pièce jointe ouverte.
3. Rattacher à une candidature (entreprise, poste, domaine de l'expéditeur). En cas de doute, demander à l'utilisateur.
4. Afficher une proposition « Passer en Entretien ? » à confirmer ou ignorer.

Coût de l'IA non chiffré : à mesurer sur un échantillon.

## RGPD et mentions

- Ne pas conserver le message brut après classement ; garder l'expéditeur, l'objet, la date et la proposition 30 jours au plus.
- Ces mails contiennent des données de tiers (recruteurs) : mettre à jour la politique de confidentialité (finalité, durée, Gemini et Cloudflare comme sous-traitants) et les CGU.
- Permettre de désactiver l'adresse et d'en générer une nouvelle.
- Durées et mentions à valider avant la mise en ligne.

## Proposition de tickets

| Ticket | Points |
|---|---|
| Spike technique : réception Cloudflare sur un sous-domaine, confirmation de transfert Gmail et Outlook | 1 |
| Feat : adresse par compte et réception des messages | 3 |
| Feat : classement, rattachement et proposition de statut à confirmer | 3 |
| Chore : politique de confidentialité, CGU, durée de conservation | 1 |
| Plus tard : connexion Outlook, puis Gmail, selon l'usage | 5 puis 8 |
