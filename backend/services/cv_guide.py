"""CV guide (AXE-1654) : texte d'aide affiché dans l'aperçu d'un CV de base encore vide.

Affichage seulement : `with_guide` ne sert qu'au rendu HTML d'aperçu (paramètre `guide` de
render_cv_html). Le CV enregistré, le PDF, l'IA et le score ATS ne le voient jamais.
"""

import re

# Caractères Unicode à usage privé : survivent à l'échappement Jinja, puis deviennent un <span>.
_OPEN = ""
_CLOSE = ""

_GUIDE_STYLE = "<style>.cv-guide{opacity:.45;font-style:italic}</style>"


def _g(text: str) -> str:
    return f"{_OPEN}{text}{_CLOSE}"


def _filled(value) -> bool:
    return bool(str(value or "").strip())


def _has_content(cv: dict) -> bool:
    exps = [
        e
        for e in (cv.get("experiences") or [])
        if isinstance(e, dict)
        and (e.get("poste") or e.get("entreprise") or any(e.get("bullet_points") or []))
    ]
    forms = [
        f
        for f in (cv.get("formations") or [])
        if isinstance(f, dict) and (f.get("diplome") or f.get("etablissement") or f.get("date"))
    ]
    return bool(exps or forms)


def _filled_list(items, *keys) -> bool:
    for it in items or []:
        if isinstance(it, dict):
            if any(_filled(it.get(k)) for k in keys):
                return True
        elif _filled(it):
            return True
    return False


def _exp(n: int, bullets: tuple[str, ...]) -> dict:
    return {
        "id": f"guide_exp_{n}",
        "poste": _g(f"Intitulé du poste {n}"),
        "entreprise": _g("Entreprise"),
        "lieu": _g("Ville"),
        "date_debut": _g("Début"),
        "date_fin": _g("Fin"),
        "bullet_points": [_g(b) for b in bullets],
    }


# Densité d'un vrai CV d'une page, mais formulations visiblement guides (aucun faux nom ni vraie entreprise).
_GUIDE_EXPERIENCES = (
    (
        "Ce que tu as fait, avec un résultat chiffré : +20 % de ventes, 15 clients suivis…",
        "Une mission dont tu es fier, en une phrase",
        "Un outil ou une méthode que tu as utilisé au quotidien",
    ),
    (
        "Une réalisation concrète, avec un chiffre si possible",
        "Une responsabilité : équipe, budget, projet…",
        "Ce que tu as appris ou amélioré",
    ),
    (
        "Ta mission principale, en une phrase",
        "Un résultat ou un retour positif obtenu",
    ),
)

_GUIDE_SKILLS = (
    "Compétence clé du métier",
    "Un savoir-faire technique",
    "Une méthode de travail",
    "Une qualité humaine",
    "Une compétence demandée dans tes offres",
    "Un savoir-être",
)


def with_guide(cv: dict) -> dict:
    """Copie du CV où chaque champ ou section vide reçoit son texte guide.

    Seulement tant que le CV n'a ni expérience ni formation : un CV importé ou rempli
    n'est pas touché.
    """
    if _has_content(cv):
        return cv
    out = dict(cv)
    scalars = {
        "prenom": "Prénom",
        "nom": "Nom",
        "titre_professionnel": "Titre du poste visé",
        "email": "E-mail",
        "telephone": "Téléphone",
        "linkedin": "LinkedIn",
        "resume": (
            "Accroche : 2 ou 3 phrases qui disent qui tu es, "
            "ce que tu sais faire et ce que tu cherches."
        ),
    }
    for key, text in scalars.items():
        if not _filled(out.get(key)):
            out[key] = _g(text)

    comp = dict(out.get("competences") or {})
    if not _filled_list(comp.get("techniques")):
        comp["techniques"] = [_g(t) for t in _GUIDE_SKILLS]
    if not (_filled_list(comp.get("logiciels")) or _filled_list(comp.get("informatiques"))):
        comp["logiciels"] = [_g("Un logiciel métier"), _g("Un outil bureautique")]
    if not _filled_list(comp.get("langues"), "langue", "niveau"):
        comp["langues"] = [
            {"langue": _g("Une langue"), "niveau": _g("niveau")},
            {"langue": _g("Une autre langue"), "niveau": _g("niveau")},
        ]
    if not (_filled_list(comp.get("autres")) or _filled_list(out.get("loisirs"))):
        comp["autres"] = [_g("Un centre d'intérêt"), _g("Une activité, un engagement")]
    out["competences"] = comp

    out["experiences"] = [_exp(i, b) for i, b in enumerate(_GUIDE_EXPERIENCES, start=1)]
    out["formations"] = [
        {
            "diplome": _g("Diplôme le plus récent"),
            "etablissement": _g("École"),
            "date": _g("Année"),
        },
        {"diplome": _g("Diplôme précédent"), "etablissement": _g("École"), "date": _g("Année")},
    ]
    if not _filled_list(out.get("certifications"), "nom", "organisme"):
        out["certifications"] = [
            {"nom": _g("Une certification"), "organisme": _g("Organisme"), "date": _g("Année")}
        ]
    if not _filled_list(out.get("projets"), "nom", "description"):
        out["projets"] = [
            {"nom": _g("Un projet"), "description": _g("Ce que tu as fait et ce que ça a donné")}
        ]
    return out


def mark_guide_html(html: str) -> str:
    """Remplace les marqueurs du guide par <span class="cv-guide"> (gris, italique)."""
    if _OPEN not in html:
        return html

    def _strip(m: re.Match) -> str:
        return m.group(0).replace(_OPEN, "").replace(_CLOSE, "")

    # Dans les balises (attributs) et le <title>, texte brut : pas de <span>.
    html = re.sub(r"<title>.*?</title>", _strip, html, flags=re.S | re.I)
    html = re.sub(r"<[^>]*>", _strip, html)
    html = re.sub(
        f"{_OPEN}([^<{_OPEN}{_CLOSE}]*){_CLOSE}", r'<span class="cv-guide">\1</span>', html
    )
    html = html.replace(_OPEN, "").replace(_CLOSE, "")
    return html.replace("</head>", _GUIDE_STYLE + "</head>", 1)
