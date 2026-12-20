# Banc d'essai Gemini / Claude et choix du modèle par usage

> Gemini est retiré du code depuis [AXE-1583](https://linear.app/axel-project/issue/AXE-1583) :
> le banc compare désormais les modèles Claude entre eux, et les modèles par défaut de
> `backend/llm.py` sont ceux de la section « Modèles par défaut » ci-dessous. Les chiffres
> Gemini restent comme référence historique.

Tickets : [AXE-1577](https://linear.app/axel-project/issue/AXE-1577) (banc d'essai) et
[AXE-1574](https://linear.app/axel-project/issue/AXE-1574) (modèle par usage, coût mensuel).

## Le banc d'essai (AXE-1577)

Script : `backend/scripts/bench_llm.py`. Cas : `tests/fixtures/bench_llm/cas.json`.

- 24 adaptations (un CV et une offre) et 10 imports, sur 10 CV et 10 offres **fictifs**
  (étudiante en alternance, développeur senior, infirmière, commercial, comptable, chef de
  chantier, reconversion UX, data analyst junior, logistique, CV en anglais).
- Les PDF d'import sont générés à la volée : 3 mises en page (simple, dense, colonnes) et
  3 « scans » (image sans texte), qui passent par l'usage `vision`.
- Chaque cas passe par `backend/llm.py`, avec le prompt de production, une fois par candidat
  (par défaut : `claude-haiku-5-5`, `claude-sonnet-5-5` ; le premier sert de référence).
- Rien n'est écrit en base : le plafond et le journal d'usage sont remplacés par un relevé local.

### Commandes

```bash
# À blanc : faux clients, aucune clé, aucun appel réseau (couvert par tests/test_bench_llm.py)
PYTHONPATH=. .venv/bin/python backend/scripts/bench_llm.py --a-blanc

# Réel, petit volume (4 adaptations, 4 imports dont 1 scan, 3 candidats = 24 appels)
PYTHONPATH=. .venv/bin/python backend/scripts/bench_llm.py --limite 4 --out docs/bench-llm/resultats.md

# Réel, jeu complet (102 appels)
PYTHONPATH=. .venv/bin/python backend/scripts/bench_llm.py --out docs/bench-llm/resultats.md
```

Les clés sont lues **uniquement** dans `~/.config/axeljob-bench.env` (ou `--cles CHEMIN`),
jamais dans le `.env` du dépôt ni dans le shell. Le script refuse de tourner si
`ANTHROPIC_API_KEY` est vide. Autres options : `--modeles` (candidats `anthropic:modèle`
séparés par des virgules, le premier sert de référence), `--usages adapt,import`.

### Mesures

| Mesure | Adaptation | Import |
|---|---|---|
| JSON valide | clés exactes `resume`, `experiences`, `mots_cles_cache`, `poste_offre` | objet `cv` avec `experiences` |
| Champs conservés | mêmes ids d'expérience que la source | prénom, nom, e-mail, téléphone, ville, entreprises, dates de début, diplômes retrouvés |
| Invention | chiffre ou diplôme absent du CV source | entreprise ou année absente du CV source |
| Ajouts hors CV (signalé, pas bloquant) | compétence de l'offre écrite dans le texte visible sans appui dans le CV | - |
| A4 | texte visible au plus 15 % plus long que la source, 5 puces max par expérience | - |
| Mots-clés | part des mots-clés de l'offre repris dans le résumé et les puces | - |
| Latence, coût | temps de l'appel ; coût calculé par `llm.cost_usd` | idem |

Verdict « Prêt ? » : JSON valide à 100 % sans erreur, pas plus d'inventions que la référence
(premier candidat ; Gemini avant AXE-1583), champs et A4 au moins à son niveau, mots-clés à 5 points près.

Limites connues :

- L'A4 est approchée par la longueur du texte (les CV sources tiennent sur une page), pas par le rendu PDF.
- Les mesures d'invention sont des contrôles automatiques simples : un « oui » mérite une relecture des cas signalés.

### Résultats

Pas encore lancés en réel (clés vides au moment de la PR). Après le lancement, le résumé est
écrit dans `docs/bench-llm/resultats.md` et recopié dans AXE-1577.

## Modèle par usage et coût mensuel (AXE-1574)

**Recommandation provisoire** : elle sera confirmée ou corrigée par le banc réel.

### Volume lu en production

Lecture seule, chiffres agrégés de `gemini_usage_log` (tokens Gemini), au 16/12/2026.

| Opération (usage) | 30 derniers jours : appels | Tokens moyens entrée / sortie | Mois le plus chargé (6 derniers mois) |
|---|---|---|---|
| `adapt_plan`, `adapt_rewrite_resume`, `adapt_optimize_ats`, `adapt_rewrite_experiences` (adapt) | 39 / 32 / 30 / 30 | 1 411 / 283, 1 270 / 101, 1 153 / 159, 1 772 / 383 | novembre : 94 plans |
| `refine` (adapt) | 3 | 1 048 / 336 | - |
| `import_section` (import) | 30 | 399 / 232 | octobre : 202 appels |
| `import` (import) | 6 | 1 702 / 1 781 | juin : 19 appels |
| `letter` (letter) | 0 | 1 844 / 276 (septembre) | septembre : 4 |
| `adapt_context_image` (context_docs) | 1 | 1 136 / 5 | - |
| `select_a4`, `linkedin` | 0 sur 6 mois | - | - |

Une adaptation = 4 appels, environ 5 600 tokens en entrée et 930 en sortie (Gemini).

### Hypothèses de chiffrage

- Tarifs Anthropic du jour, par million de tokens (entrée / sortie) : Haiku 5.5 0,10 / 0,50 $,
  Sonnet 5.5 2 / 10 $, Opus 5.5 4 / 20 $ (ceux de `llm.py`). Gemini flash-lite : 0,10 / 0,40 $.
- Prudence : tokens Claude = tokens Gemini x 1,3 (autre tokenizer, texte français), et sortie
  x 3 de plus, car `llm.py` ne règle pas l'effort : Sonnet 5.5 (effort `high` par défaut) et
  Haiku 5.5 (`medium`) réfléchissent, et la réflexion est facturée en sortie.

### Tableau usage par usage

| Usage | Modèle recommandé | Coût par appel (prudent) | Coût mensuel, 30 derniers jours | Coût mensuel, mois le plus chargé | Gemini aujourd'hui (même période) |
|---|---|---|---|---|---|
| adapt (adaptation complète, 4 appels) | `claude-sonnet-5-5` | 0,051 $ par adaptation (Haiku : 0,0025 $) | 1,72 $ (Haiku : 0,09 $) | 4,40 $ (Haiku : 0,22 $) | 0,03 $ / 0,08 $ |
| import (texte) | `claude-haiku-5-5` | 0,0037 $ par import complet, 0,0005 $ par section | 0,04 $ | 0,14 $ | 0,01 $ / 0,04 $ |
| import_fallback | `claude-sonnet-5-5` | 0,074 $ (rare) | ~0 $ | ~0 $ | - |
| vision (scans) | `claude-haiku-5-5`, Sonnet si le banc montre des pertes | 0,004 $ | ~0 $ | ~0 $ | - |
| letter | `claude-sonnet-5-5` | 0,016 $ par lettre | 0 $ | 0,06 $ (4 lettres) | ~0 $ |
| context_docs | `claude-haiku-5-5` | 0,0002 $ | ~0 $ | ~0 $ | ~0 $ |
| select_a4, linkedin, health | `claude-haiku-5-5` | < 0,001 $ | 0 $ (aucun appel relevé) | 0 $ | 0 $ |
| **Total** | | | **~1,8 $ / mois** | **~4,6 $ / mois** | ~0,04 $ / ~0,12 $ |

À 10 fois le mois le plus chargé, le total reste près de 46 $ par mois avec Sonnet pour
l'adaptation (moins de 4 $ avec Haiku partout).

### Résultat du banc réel (16/12/2026, jeu complet, 102 appels, 0 erreur)

Détail : `docs/bench-llm/resultats.md`. CV et offres fictifs uniquement.

| Usage | Modèle | Coût moyen par appel | Latence moyenne | Mots-clés de l'offre repris | Cas avec invention | Ajouts absents du CV |
|---|---|---|---|---|---|---|
| adapt | Gemini flash-lite (référence) | 0,0004 $ | 1,4 s | 35 % | 2 sur 24 | 23 |
| adapt | Claude Haiku 5.5 | 0,0009 $ | 4,3 s | 46 % | 1 sur 24 | 37 |
| adapt | Claude Sonnet 5.5 | 0,0154 $ | 4,7 s | 37 % | 0 sur 24 | 25 |
| import | Gemini (référence) | 0,0005 $ | 4,8 s | - | 0 sur 10 | - |
| import | Claude Haiku 5.5 | 0,0011 $ | 6,7 s | - | 0 sur 10 | - |
| import | Claude Sonnet 5.5 | 0,0132 $ | 5,0 s | - | 0 sur 10 | - |

- JSON valide et champs conservés : 100 % partout.
- Coûts réels un peu sous l'estimation prudente ci-dessus : l'estimation mensuelle reste un plafond.
- Haiku reprend plus de mots-clés de l'offre, mais ajoute plus de termes absents du CV
  (par exemple des technologies jamais citées). Sonnet n'a inventé aucun chiffre ni diplôme.
- La mesure « A4 » du banc (longueur à +15 % de la source au plus) est à 0 % pour tous :
  l'adaptation allonge toujours le texte. Elle ne départage pas les modèles ; c'est la
  sélection A4 (AXE-1657) qui garde le CV sur une page.

### Modèles par défaut (dans le code depuis AXE-1583)

Sans variable `LLM_*` sur le serveur, chaque usage prend ce modèle (`_DEFAULTS` de
`backend/llm.py`). Une ligne `LLM_<USAGE>=anthropic:modèle` le remplace ; tout autre
fournisseur est refusé.

```
LLM_ADAPT=anthropic:claude-sonnet-5-5
LLM_SELECT_A4=anthropic:claude-sonnet-5-5
LLM_IMPORT=anthropic:claude-haiku-5-5
LLM_IMPORT_FALLBACK=anthropic:claude-sonnet-5-5
LLM_VISION=anthropic:claude-haiku-5-5
LLM_VISION_FALLBACK=anthropic:claude-sonnet-5-5
LLM_LETTER=anthropic:claude-sonnet-5-5
LLM_CONTEXT_DOCS=anthropic:claude-haiku-5-5
LLM_LINKEDIN=anthropic:claude-haiku-5-5
LLM_HEALTH=anthropic:claude-haiku-5-5
```

`LLM_SELECT_A4` passe de Haiku (recommandation du banc) à Sonnet, sur décision de Louis.

### Crédits

Recommandation prudente : un workspace Console « AxeL Job » à part dans la même organisation
que Fluo, avec sa propre clé et une limite de dépense mensuelle (par exemple 10 $). Les crédits
Max (100 $ par mois) restent partagés au niveau de l'organisation ; au volume actuel, AxeL Job en
consommerait moins de 5 %. La décision reste à prendre par Louis.
