#!/usr/bin/env python3
"""
Sélection du contenu CV pour tenir sur une page A4 (AXE-1657).
Appelée seulement quand le PDF du CV adapté dépasse une page : l'IA choisit quoi retirer,
les points les moins utiles pour l'offre d'abord. Identité, coordonnées, titre et résumé
ne sont jamais dans la sélection.
"""

import json

from backend import llm
from backend.config import MAX_BULLETS_PER_EXPERIENCE, cv_bullets

SELECT_A4_SYSTEM = f"""Tu es un expert en recrutement et en rédaction de CV.
Le CV doit tenir sur UNE SEULE page A4 et il déborde. On te donne un CV complet et (optionnellement) une offre d'emploi.
Tu dois choisir QUELS éléments garder pour que le CV tienne sur une page, en retirant le moins possible.

Retire juste ce qu'il faut, dans cet ordre :
1. Les derniers points des expériences : ils sont rangés du plus utile au moins utile pour l'offre. Pour chaque expérience indique combien de points garder (1 à {MAX_BULLETS_PER_EXPERIENCE}, les premiers dans l'ordre fourni) : plus pour les expériences les plus pertinentes, au moins 2 quand l'expérience en a 2 ou plus. Un contexte rempli prend une ligne de plus sous le poste : compte-le.
2. Puis les projets peu pertinents (0 à 2), les certifications et langues en trop, les compétences techniques et logiciels en trop (garde-en 6 à 12 au total), les formations les moins utiles (garde-en au moins une).
3. En dernier recours seulement : une expérience entière, ancienne et peu utile pour l'offre. Garde au moins une expérience.

Si une offre est fournie, l'utilité se juge par rapport à ce poste (mots-clés, secteur, métier). Sans offre : récence, niveau de responsabilité, diversité.
Tu ne dois JAMAIS inventer d'élément : tu sélectionnes uniquement parmi ceux fournis dans le CV.
Retourne UNIQUEMENT un objet JSON valide, sans markdown ni commentaire."""


# En dessous (moins de 10 % de page en trop), seuls des points d'expérience sont retirés.
DEBORDEMENT_LEGER = 1.10


def _exp_id(exp: dict, i: int) -> str:
    """Id d'une expérience dans la sélection (même repli dans le prompt et à l'application)."""
    return str(exp.get("id") or f"exp_{i + 1}")


def pdf_page_fill(pdf_bytes: bytes) -> float:
    """Hauteur du CV en pages : 1.0 = une page pleine, 1.3 = 30 % de page en trop."""
    import fitz

    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        last = doc[doc.page_count - 1]
        bottom = max((b[3] for b in last.get_text("blocks")), default=0.0)
        fill = bottom / last.rect.height
        # 2e page sans texte (marge ou fond qui déborde) : déborde quand même, de peu.
        return doc.page_count - 1 + (max(fill, 0.02) if doc.page_count > 1 else fill)


def _build_select_prompt(cv: dict, offre: dict | None, pages: float | None = None) -> str:
    """Construit le prompt pour la sélection A4."""
    experiences = []
    for i, exp in enumerate((cv.get("experiences") or [])[:12]):
        experiences.append(
            {
                "id": _exp_id(exp, i),
                "poste": (exp.get("poste") or "").strip(),
                "entreprise": (exp.get("entreprise") or "").strip(),
                "contexte": (exp.get("contexte") or "").strip(),
                "bullet_points": cv_bullets(exp.get("bullet_points")),
            }
        )

    formations = []
    for i, f in enumerate((cv.get("formations") or [])[:10]):
        formations.append(
            {
                "index": i,
                "diplome": (f.get("diplome") or "").strip(),
                "etablissement": (f.get("etablissement") or "").strip(),
                "date": (f.get("date") or "").strip(),
            }
        )

    projets = []
    for i, p in enumerate((cv.get("projets") or [])[:8]):
        projets.append(
            {
                "index": i,
                "nom": (p.get("nom") or "").strip(),
                "description": (p.get("description") or "")[:200].strip(),
            }
        )

    comp = cv.get("competences") or {}
    tech = comp.get("techniques") or comp.get("competences_techniques") or []
    logiciels = comp.get("logiciels") or comp.get("informatiques") or []
    if isinstance(tech, list):
        tech = [str(t).strip() for t in tech if t]
    else:
        tech = []
    if isinstance(logiciels, list):
        logiciels = [str(sw).strip() for sw in logiciels if sw]
    else:
        logiciels = []

    certs = cv.get("certifications") or []
    langues = (comp.get("langues") or []) if isinstance(comp.get("langues"), list) else []

    if offre and (offre.get("titre") or offre.get("entreprise") or offre.get("mots_cles_extraits")):
        titre = (offre.get("titre") or "").strip()
        entreprise = (offre.get("entreprise") or "").strip()
        mots = (offre.get("mots_cles_extraits") or [])[:30]
        if isinstance(mots, list):
            mots_str = ", ".join(str(m) for m in mots)
        else:
            mots_str = str(mots)
        offre_block = f"""
<offre>
Titre : {titre}
Entreprise : {entreprise}
Mots-clés : {mots_str}
</offre>
"""
    else:
        offre_block = "\n<offre>Aucune offre (CV générique : sélectionne les éléments les plus représentatifs du profil).</offre>\n"

    taille = (
        f"\n<taille>Le CV fait environ {pages:.2f} pages : retire environ {(pages - 1) / pages:.0%} du contenu.</taille>\n"
        if pages and pages > 1
        else ""
    )
    if pages and 1 < pages < DEBORDEMENT_LEGER:
        taille = (
            f"\n<taille>Le CV fait environ {pages:.2f} pages : il déborde à peine. Retire seulement "
            "les derniers points des expériences (étape 1), le moins possible, et garde tout le reste.</taille>\n"
        )

    return f"""<cv>
<experiences>
{json.dumps(experiences, ensure_ascii=False, indent=2)}
</experiences>
<formations>
{json.dumps(formations, ensure_ascii=False, indent=2)}
</formations>
<projets>
{json.dumps(projets, ensure_ascii=False, indent=2)}
</projets>
<competences_techniques>
{json.dumps(tech, ensure_ascii=False)}
</competences_techniques>
<logiciels>
{json.dumps(logiciels, ensure_ascii=False)}
</logiciels>
<certifications>
{json.dumps([(c.get("nom") or "")[:80] for c in certs[:15]], ensure_ascii=False)}
</certifications>
<langues>
{json.dumps([(lg.get("langue") or "") + " - " + (lg.get("niveau") or "") for lg in langues[:10] if isinstance(lg, dict)], ensure_ascii=False)}
</langues>
</cv>
{offre_block}{taille}
<instructions>
Choisis les éléments à GARDER pour un CV d'une page A4, les plus pertinents pour l'offre (ou les plus représentatifs sans offre).
Retourne UNIQUEMENT un JSON avec exactement ces clés (utilise les ids des expériences et les index pour formations/projets/certifications/langues) :

{{
  "experience_ids": ["id1", "id2", ...],
  "experience_bullets": {{ "id1": 2, "id2": 1, ... }},
  "formation_indices": [0, 1, ...],
  "projet_indices": [0, ...],
  "competence_techniques": ["item1", "item2", ...],
  "competence_logiciels": ["item1", ...],
  "certification_indices": [0, 1, ...],
  "langue_indices": [0, 1, ...]
}}

- experience_ids : liste des id d'expériences à garder.
- experience_bullets : pour chaque id, nombre de bullet points à garder (1 à {MAX_BULLETS_PER_EXPERIENCE}).
- formation_indices, projet_indices, certification_indices, langue_indices : indices dans les listes fournies (0-based).
- competence_techniques et competence_logiciels : sous-ensemble des listes fournies (recopie les chaînes à l'identique).
</instructions>"""


def select_cv_content_for_a4(
    cv: dict,
    offre: dict | None = None,
    user_id: str | None = None,
    pages: float | None = None,
) -> dict:
    """
    Demande à l'IA quoi garder pour tenir sur une page A4 (``pages`` : hauteur actuelle mesurée).
    Retourne la sélection normalisée. Lève une exception (LLMError, quota, réponse invalide) :
    à l'appelant de garder le CV adapté tel quel.
    """
    sel = llm.generate_json(
        "select_a4",
        _build_select_prompt(cv, offre, pages),
        schema=select_a4_schema(cv),
        system=SELECT_A4_SYSTEM,
        user_id=user_id,
        temperature=0.2,
    )
    if not isinstance(sel, dict) or not isinstance(sel.get("experience_ids"), list):
        provider, model = llm.model_for("select_a4")
        raise llm.LLMError(
            "gemini_unparseable", "Sélection A4 sans experience_ids", provider, model
        )

    out = {"experience_ids": [str(x) for x in sel["experience_ids"]]}
    exp_bullets = sel.get("experience_bullets")
    out["experience_bullets"] = (
        {
            str(k): int(v)
            for k, v in exp_bullets.items()
            if isinstance(v, int | float) and 1 <= int(v) <= MAX_BULLETS_PER_EXPERIENCE
        }
        if isinstance(exp_bullets, dict)
        else {}
    )
    if pages and pages < DEBORDEMENT_LEGER:
        # Débordement léger : toutes les expériences et sections restent, seuls des points partent.
        out["experience_ids"] = [_exp_id(e, i) for i, e in enumerate(cv.get("experiences") or [])]
        return out
    for key in ("formation_indices", "projet_indices", "certification_indices", "langue_indices"):
        val = sel.get(key)
        out[key] = (
            [int(x) for x in val if isinstance(x, int | float)] if isinstance(val, list) else []
        )
    for key in ("competence_techniques", "competence_logiciels"):
        val = sel.get(key)
        out[key] = [str(x).strip() for x in val if x] if isinstance(val, list) else []
    return out


def apply_selection_to_cv(cv: dict, selection: dict | None) -> dict:
    """
    Retourne une copie du CV filtrée selon la sélection A4.
    Si selection est None, retourne cv tel quel (le rendu fera le truncation par défaut).
    """
    if not selection:
        return dict(cv)

    from copy import deepcopy

    out = deepcopy(cv)

    exp_ids = {str(x) for x in selection.get("experience_ids") or []}
    exp_bullets = selection.get("experience_bullets") or {}
    # Ordre du CV gardé ; une sélection qui ne retrouve aucune expérience ne vide pas le CV.
    kept = []
    for i, e in enumerate(out.get("experiences") or []):
        eid = _exp_id(e, i)
        if eid not in exp_ids:
            continue
        n_bullets = exp_bullets.get(eid, 2)
        if isinstance(n_bullets, int | float):
            n_bullets = max(1, min(MAX_BULLETS_PER_EXPERIENCE, int(n_bullets)))
        else:
            n_bullets = 2
        kept.append({**e, "bullet_points": cv_bullets(e.get("bullet_points"))[:n_bullets]})
    if kept:
        out["experiences"] = kept

    form_idx = selection.get("formation_indices")
    if isinstance(form_idx, list):
        all_form = out.get("formations") or []
        kept_form = [all_form[i] for i in form_idx if 0 <= i < len(all_form)]
        if kept_form:  # jamais de CV sans formation
            out["formations"] = kept_form

    proj_idx = selection.get("projet_indices")
    if proj_idx is not None and isinstance(proj_idx, list):
        all_proj = out.get("projets") or []
        out["projets"] = [all_proj[i] for i in proj_idx if 0 <= i < len(all_proj)]

    cert_idx = selection.get("certification_indices")
    if cert_idx is not None and isinstance(cert_idx, list):
        all_cert = out.get("certifications") or []
        out["certifications"] = [all_cert[i] for i in cert_idx if 0 <= i < len(all_cert)]

    lang_idx = selection.get("langue_indices")
    comp = out.get("competences") or {}
    if isinstance(comp, dict):
        comp = dict(comp)
        langues_all = comp.get("langues") or []
        lang_idx = lang_idx if isinstance(lang_idx, list) else []
        kept_lang = [langues_all[i] for i in lang_idx if 0 <= i < len(langues_all)]
        if kept_lang:  # jamais de CV sans langue
            comp["langues"] = kept_lang
        tech_sel = selection.get("competence_techniques")
        if isinstance(tech_sel, list) and tech_sel:
            comp["techniques"] = tech_sel
        log_sel = selection.get("competence_logiciels")
        if isinstance(log_sel, list) and log_sel:
            comp["logiciels"] = log_sel
        out["competences"] = comp

    return out


def select_a4_schema(cv: dict) -> dict:
    """Schéma de sortie de la sélection A4 (sorties structurées de Claude).

    experience_bullets a pour clés les ids des expériences du prompt : les sorties structurées
    veulent additionalProperties à false, donc une propriété par id (même repli exp_N que le prompt).
    Pas de bornes 1 à 5 (refusées par les sorties structurées) : la normalisation les applique.
    """
    ids = list(
        dict.fromkeys(
            str(e.get("id") or f"exp_{i + 1}")
            for i, e in enumerate((cv.get("experiences") or [])[:12])
        )
    )
    integer = {"type": "integer"}
    indices = {"type": "array", "items": integer}
    strings = {"type": "array", "items": {"type": "string"}}
    props = {
        "experience_ids": {
            "type": "array",
            "items": {"type": "string", "enum": ids} if ids else {"type": "string"},
        },
        "experience_bullets": {
            "type": "object",
            "properties": {i: integer for i in ids},
            "required": [],
            "additionalProperties": False,
        },
        "formation_indices": indices,
        "projet_indices": indices,
        "competence_techniques": strings,
        "competence_logiciels": strings,
        "certification_indices": indices,
        "langue_indices": indices,
    }
    return {
        "type": "object",
        "properties": props,
        "required": list(props),
        "additionalProperties": False,
    }
