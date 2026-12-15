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


def with_guide(cv: dict) -> dict:
    """Copie du CV où chaque champ vide reçoit son texte guide.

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
        "resume": (
            "Accroche : 2 ou 3 phrases qui disent qui tu es, "
            "ce que tu sais faire et ce que tu cherches."
        ),
    }
    for key, text in scalars.items():
        if not _filled(out.get(key)):
            out[key] = _g(text)
    comp = dict(out.get("competences") or {})
    if not [t for t in (comp.get("techniques") or []) if _filled(t)]:
        comp["techniques"] = [_g(f"Compétence {i}") for i in (1, 2, 3)]
        out["competences"] = comp
    out["experiences"] = [
        {
            "id": "guide_exp",
            "poste": _g("Intitulé du poste"),
            "entreprise": _g("Entreprise"),
            "date_debut": _g("Début"),
            "date_fin": _g("Fin"),
            "bullet_points": [_g("Ce que tu as fait, avec un résultat chiffré si possible")],
        }
    ]
    out["formations"] = [
        {"diplome": _g("Diplôme"), "etablissement": _g("École"), "date": _g("Année")}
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
