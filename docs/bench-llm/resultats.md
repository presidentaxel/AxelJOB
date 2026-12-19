## adapt

| Candidat | Cas | JSON valide | Champs conservés | Cas avec invention | A4 | Mots-clés | Latence moy. | Coût moy./appel | Erreurs | Prêt ? |
|---|---|---|---|---|---|---|---|---|---|---|
| gemini | 24 | 100 % | 100 % | 2 | 0 % | 35 % | 1.4 s | 0.00040 $ | 0 | référence |
| anthropic:claude-haiku-5-5 | 24 | 100 % | 100 % | 1 | 0 % | 46 % | 4.3 s | 0.00093 $ | 0 | oui |
| anthropic:claude-sonnet-5-5 | 24 | 100 % | 100 % | 0 | 0 % | 37 % | 4.7 s | 0.01543 $ | 0 | oui |

## import

| Candidat | Cas | JSON valide | Champs conservés | Cas avec invention | A4 | Mots-clés | Latence moy. | Coût moy./appel | Erreurs | Prêt ? |
|---|---|---|---|---|---|---|---|---|---|---|
| gemini | 10 | 100 % | 100 % | 0 | - | - | 4.8 s | 0.00046 $ | 0 | référence |
| anthropic:claude-haiku-5-5 | 10 | 100 % | 100 % | 0 | - | - | 6.7 s | 0.00110 $ | 0 | oui |
| anthropic:claude-sonnet-5-5 | 10 | 100 % | 100 % | 0 | - | - | 5.0 s | 0.01318 $ | 0 | oui |

## Détail par cas

| Usage | Cas | Modèle | JSON | Inventions | Ajouts hors CV | Erreur |
|---|---|---|---|---|---|---|
| adapt | cv01+of01 | gemini:gemini-2.5-flash-lite | oui | - | reseaux sociaux | - |
| adapt | cv01+of01 | anthropic:claude-haiku-5-5 | oui | - | reseaux sociaux | - |
| adapt | cv01+of01 | anthropic:claude-sonnet-5-5 | oui | - | reseaux sociaux | - |
| adapt | cv02+of02 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv02+of02 | anthropic:claude-haiku-5-5 | oui | - | mentorat | - |
| adapt | cv02+of02 | anthropic:claude-sonnet-5-5 | oui | - | mentorat | - |
| adapt | cv03+of03 | gemini:gemini-2.5-flash-lite | oui | - | education therapeutique | - |
| adapt | cv03+of03 | anthropic:claude-haiku-5-5 | oui | - | chimiotherapie, education therapeutique, travail en equipe | - |
| adapt | cv03+of03 | anthropic:claude-sonnet-5-5 | oui | - | dossier patient, travail en equipe | - |
| adapt | cv04+of04 | gemini:gemini-2.5-flash-lite | oui | - | crm, grands comptes | - |
| adapt | cv04+of04 | anthropic:claude-haiku-5-5 | oui | - | crm, grands comptes | - |
| adapt | cv04+of04 | anthropic:claude-sonnet-5-5 | oui | - | crm, grands comptes | - |
| adapt | cv05+of05 | gemini:gemini-2.5-flash-lite | oui | - | sage, tresorerie | - |
| adapt | cv05+of05 | anthropic:claude-haiku-5-5 | oui | - | cloture, consolidation, sage, tresorerie | - |
| adapt | cv05+of05 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv06+of06 | gemini:gemini-2.5-flash-lite | oui | - | management | - |
| adapt | cv06+of06 | anthropic:claude-haiku-5-5 | oui | - | - | - |
| adapt | cv06+of06 | anthropic:claude-sonnet-5-5 | oui | - | management | - |
| adapt | cv07+of07 | gemini:gemini-2.5-flash-lite | oui | - | recherche utilisateur | - |
| adapt | cv07+of07 | anthropic:claude-haiku-5-5 | oui | - | recherche utilisateur, tests utilisateurs | - |
| adapt | cv07+of07 | anthropic:claude-sonnet-5-5 | oui | - | recherche utilisateur, tests utilisateurs | - |
| adapt | cv08+of08 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv08+of08 | anthropic:claude-haiku-5-5 | oui | - | - | - |
| adapt | cv08+of08 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv09+of09 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv09+of09 | anthropic:claude-haiku-5-5 | oui | - | kpi | - |
| adapt | cv09+of09 | anthropic:claude-sonnet-5-5 | oui | - | kpi | - |
| adapt | cv10+of10 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv10+of10 | anthropic:claude-haiku-5-5 | oui | - | data-driven, okr | - |
| adapt | cv10+of10 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv01+of07 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv01+of07 | anthropic:claude-haiku-5-5 | oui | - | accessibilite | - |
| adapt | cv01+of07 | anthropic:claude-sonnet-5-5 | oui | - | design system, prototypage, recherche utilisateur | - |
| adapt | cv02+of08 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv02+of08 | anthropic:claude-haiku-5-5 | oui | - | tableaux de bord | - |
| adapt | cv02+of08 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv03+of09 | gemini:gemini-2.5-flash-lite | oui | - | management | - |
| adapt | cv03+of09 | anthropic:claude-haiku-5-5 | oui | - | - | - |
| adapt | cv03+of09 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv04+of09 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv04+of09 | anthropic:claude-haiku-5-5 | oui | - | - | - |
| adapt | cv04+of09 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv05+of08 | gemini:gemini-2.5-flash-lite | oui | - | e-commerce | - |
| adapt | cv05+of08 | anthropic:claude-haiku-5-5 | oui | - | tableaux de bord | - |
| adapt | cv05+of08 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv06+of09 | gemini:gemini-2.5-flash-lite | oui | - | management, management d'equipe | - |
| adapt | cv06+of09 | anthropic:claude-haiku-5-5 | oui | - | management, management d'equipe | - |
| adapt | cv06+of09 | anthropic:claude-sonnet-5-5 | oui | - | management, management d'equipe | - |
| adapt | cv07+of01 | gemini:gemini-2.5-flash-lite | oui | - | redaction, redaction web, reseaux sociaux | - |
| adapt | cv07+of01 | anthropic:claude-haiku-5-5 | oui | - | reseaux sociaux | - |
| adapt | cv07+of01 | anthropic:claude-sonnet-5-5 | oui | - | redaction, redaction web, reseaux sociaux | - |
| adapt | cv08+of02 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv08+of02 | anthropic:claude-haiku-5-5 | oui | - | fastapi, kubernetes, postgresql | - |
| adapt | cv08+of02 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv09+of06 | gemini:gemini-2.5-flash-lite | oui | 10 | conducteur de travaux | - |
| adapt | cv09+of06 | anthropic:claude-haiku-5-5 | oui | - | conducteur de travaux, logements collectifs | - |
| adapt | cv09+of06 | anthropic:claude-sonnet-5-5 | oui | - | conducteur de travaux, planning | - |
| adapt | cv10+of07 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv10+of07 | anthropic:claude-haiku-5-5 | oui | - | design system | - |
| adapt | cv10+of07 | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| adapt | cv10+of04 | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| adapt | cv10+of04 | anthropic:claude-haiku-5-5 | oui | - | crm, prospection, salesforce | - |
| adapt | cv10+of04 | anthropic:claude-sonnet-5-5 | oui | - | grands comptes | - |
| adapt | cv02+of10 | gemini:gemini-2.5-flash-lite | oui | - | b2b saas, mobile | - |
| adapt | cv02+of10 | anthropic:claude-haiku-5-5 | oui | - | product discovery, roadmap | - |
| adapt | cv02+of10 | anthropic:claude-sonnet-5-5 | oui | - | data-driven | - |
| adapt | cv08+of10 | gemini:gemini-2.5-flash-lite | oui | 2 | b2b saas, data-driven, roadmap | - |
| adapt | cv08+of10 | anthropic:claude-haiku-5-5 | oui | 2 | mobile, roadmap | - |
| adapt | cv08+of10 | anthropic:claude-sonnet-5-5 | oui | - | data-driven | - |
| adapt | cv07+of10 | gemini:gemini-2.5-flash-lite | oui | - | data-driven, product discovery | - |
| adapt | cv07+of10 | anthropic:claude-haiku-5-5 | oui | - | product discovery, roadmap | - |
| adapt | cv07+of10 | anthropic:claude-sonnet-5-5 | oui | - | mobile, product discovery | - |
| import | cv01:simple | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv01:simple | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv01:simple | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv02:colonnes | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv02:colonnes | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv02:colonnes | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv03:dense | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv03:dense | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv03:dense | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv04:scan | gemini:gemini-2.5-pro | oui | - | - | - |
| import | cv04:scan | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv04:scan | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv05:colonnes | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv05:colonnes | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv05:colonnes | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv06:simple | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv06:simple | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv06:simple | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv07:scan | gemini:gemini-2.5-pro | oui | - | - | - |
| import | cv07:scan | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv07:scan | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv08:dense | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv08:dense | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv08:dense | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv09:colonnes | gemini:gemini-2.5-flash-lite | oui | - | - | - |
| import | cv09:colonnes | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv09:colonnes | anthropic:claude-sonnet-5-5 | oui | - | - | - |
| import | cv10:scan | gemini:gemini-2.5-pro | oui | - | - | - |
| import | cv10:scan | anthropic:claude-haiku-5-5 | oui | - | - | - |
| import | cv10:scan | anthropic:claude-sonnet-5-5 | oui | - | - | - |
