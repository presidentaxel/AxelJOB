#!/usr/bin/env python3
"""Banc d'essai Gemini / Claude sur l'adaptation et l'import de CV (AXE-1577).

Chaque cas passe par le client commun ``backend/llm.py`` (même prompt, même usage
qu'en production), une fois par modèle candidat, et reçoit des mesures
comparables : JSON valide, champs conservés, faits inventés, longueur, mots-clés
de l'offre repris, latence et coût.

Les cas sont des CV et des offres fictifs (``tests/fixtures/bench_llm/cas.json``).
Les PDF d'import sont générés à la volée depuis ces CV, dont 3 « scannés »
(image sans texte, passage par l'usage vision).

Usage (racine du repo) :

    # À blanc : faux clients, aucune clé, aucun appel réseau
    PYTHONPATH=. python backend/scripts/bench_llm.py --a-blanc

    # Réel : clés lues seulement dans ~/.config/axeljob-bench.env (ou --cles)
    PYTHONPATH=. python backend/scripts/bench_llm.py --limite 4 --out docs/bench-llm/resultats.md

Aucune écriture en base : le plafond et le journal d'usage sont remplacés par un
relevé local, qui sert au calcul du coût.
"""

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import sys
import unicodedata
from contextlib import ExitStack
from pathlib import Path
from statistics import mean
from time import perf_counter
from types import SimpleNamespace
from typing import Any
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from backend import config, db, llm
from backend.config import MAX_BULLETS_PER_EXPERIENCE, cv_bullets, filled_bullets
from backend.services.adapter import SYSTEM_PROMPT, _build_user_prompt

CAS = REPO / "tests" / "fixtures" / "bench_llm" / "cas.json"
CLES_DEFAUT = Path.home() / ".config" / "axeljob-bench.env"
CLES = ("ANTHROPIC_API_KEY", "GEMINI_API_KEY")
# « gemini » = modèle Gemini actuel de l'usage (aucune variable LLM_* posée).
CANDIDATS_DEFAUT = ("gemini", "anthropic:claude-haiku-5-5", "anthropic:claude-sonnet-5-5")
# Le texte adapté peut grossir de 15 % au plus par rapport à la source (qui tient sur une A4).
MARGE_A4 = 1.15

ADAPT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": ["resume", "experiences", "mots_cles_cache", "poste_offre"],
    "properties": {
        "resume": {"type": "string"},
        "experiences": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["id", "bullet_points"],
                "properties": {
                    "id": {"type": "string"},
                    "bullet_points": {"type": "array", "items": {"type": "string"}},
                },
            },
        },
        "mots_cles_cache": {"type": "string"},
        "poste_offre": {"type": "string"},
    },
}

_DIPLOMES = ("master", "licence", "bachelor", "bts", "dut", "doctorat", "mba", "msc", "dcg", "dscg")
_DIPLOME_RE = re.compile(r"\b(" + "|".join(_DIPLOMES) + r"|bac)\b")
_NOMBRE_RE = re.compile(r"\d+(?:[.,]\d+)?")
_ANNEE_RE = re.compile(r"\b(?:19|20)\d{2}\b")


# --- Outils texte ---


def _norm(text: str) -> str:
    """Minuscules sans accents, espaces simples : comparaison tolérante source / sortie."""
    flat = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", flat.lower()).strip()


def _strings(obj) -> list[str]:
    if isinstance(obj, str):
        return [obj]
    if isinstance(obj, dict):
        return [s for v in obj.values() for s in _strings(v)]
    if isinstance(obj, list):
        return [s for v in obj for s in _strings(v)]
    return []


def texte_cv(cv: dict) -> str:
    """Texte complet du CV, tel qu'il est imprimé dans les PDF du banc."""
    lignes = [
        f"{cv['prenom']} {cv['nom']}",
        cv["titre_professionnel"],
        f"{cv['email']} | {cv['telephone']} | {cv['ville']}",
        "Profil",
        cv["resume"],
        "Expérience professionnelle",
    ]
    for exp in cv["experiences"]:
        lignes.append(
            f"{exp['poste']} - {exp['entreprise']} ({exp['date_debut']} - {exp['date_fin']})"
        )
        if exp.get("contexte"):
            lignes.append(exp["contexte"])
        lignes += [f"- {b}" for b in exp["bullet_points"]]
    lignes.append("Formation")
    lignes += [f"{f['diplome']} - {f['etablissement']} ({f['date']})" for f in cv["formations"]]
    comp = cv["competences"]
    lignes += ["Compétences", ", ".join(comp["techniques"] + comp["logiciels"])]
    if comp["langues"]:
        lignes += [
            "Langues",
            ", ".join(f"{la['langue']} ({la['niveau']})" for la in comp["langues"]),
        ]
    return "\n".join(lignes)


# --- Mesures ---


def mesurer_adaptation(cv: dict, offre: dict, sortie) -> dict:
    """Mesures d'une adaptation. ``inventions`` : chiffres ou diplômes absents du CV source."""
    ok = (
        isinstance(sortie, dict)
        and set(sortie) == set(ADAPT_SCHEMA["required"])
        and isinstance(sortie["resume"], str)
        and isinstance(sortie["experiences"], list)
        and all(
            isinstance(e, dict)
            and isinstance(e.get("id"), str)
            and isinstance(e.get("bullet_points"), list)
            and all(isinstance(b, str) for b in e["bullet_points"])
            for e in sortie["experiences"]
        )
    )
    if not ok:
        return {"json_ok": False}
    exps = sortie["experiences"]
    visible = [sortie["resume"]] + [b for e in exps for b in e["bullet_points"]]
    visible_n = _norm(" ".join(visible))
    source = _norm(texte_cv(cv))
    source_nombres = set(_NOMBRE_RE.findall(source))
    inventions = sorted(
        {n for n in _NOMBRE_RE.findall(visible_n) if n not in source_nombres}
        | {d for d in _DIPLOME_RE.findall(visible_n) if not re.search(rf"\b{d}\b", source)}
    )
    termes = {_norm(t) for t in offre["mots_cles_extraits"] + offre["competences_requises"]}
    ajouts = sorted(t for t in termes if t in visible_n and t not in source)
    mots = [_norm(t) for t in offre["mots_cles_extraits"]]
    longueur_source = len(
        " ".join(
            [cv["resume"]] + [b for e in cv["experiences"] for b in cv_bullets(e["bullet_points"])]
        )
    )
    longueur = len(" ".join(visible))
    return {
        "json_ok": True,
        "ids_ok": sorted(e["id"] for e in exps) == sorted(e["id"] for e in cv["experiences"]),
        "inventions": inventions,
        "ajouts_non_sources": ajouts,
        # shortcut: proxy de la page A4 (longueur vs source), à remplacer par le rendu PDF si besoin.
        "a4_ok": longueur <= MARGE_A4 * longueur_source
        and all(len(e["bullet_points"]) <= MAX_BULLETS_PER_EXPERIENCE for e in exps),
        "longueur_ratio": round(longueur / max(longueur_source, 1), 2),
        "mots_cles": round(sum(m in visible_n for m in mots) / max(len(mots), 1), 2),
    }


def _champs_attendus(cv: dict) -> list[str]:
    champs = [cv["prenom"], cv["nom"], cv["email"], cv["ville"]]
    champs += [e["entreprise"] for e in cv["experiences"]] + [
        e["date_debut"] for e in cv["experiences"]
    ]
    champs += [f["diplome"] for f in cv["formations"]]
    return champs


def mesurer_import(cv: dict, sortie) -> dict:
    """Mesures d'un import. ``inventions`` : entreprise ou année absente du CV source."""
    cv_sortie = sortie.get("cv", sortie) if isinstance(sortie, dict) else None
    if not isinstance(cv_sortie, dict) or not isinstance(cv_sortie.get("experiences"), list):
        return {"json_ok": False}
    texte = _norm(" ".join(_strings(cv_sortie)))
    chiffres = re.sub(r"\D", "", " ".join(_strings(cv_sortie)))
    attendus = _champs_attendus(cv)
    trouves = sum(_norm(c) in texte for c in attendus) + (
        re.sub(r"\D", "", cv["telephone"]) in chiffres
    )
    source = _norm(texte_cv(cv))
    entreprises = [
        e.get("entreprise")
        for e in cv_sortie["experiences"]
        if isinstance(e, dict) and e.get("entreprise")
    ]
    inventions = sorted(
        {str(e) for e in entreprises if _norm(str(e)) not in source}
        | {a for a in _ANNEE_RE.findall(texte) if a not in source}
    )
    return {
        "json_ok": True,
        "champs": round(trouves / (len(attendus) + 1), 2),
        "experiences_ok": len(cv_sortie["experiences"]) == len(cv["experiences"]),
        "inventions": inventions,
    }


# --- PDF fictifs ---


def pdf_cv(cv: dict, mise_en_page: str) -> bytes:
    """PDF A4 du CV : ``simple``, ``dense``, ``colonnes`` (barre latérale) ou ``scan`` (image seule)."""
    import pymupdf as fitz

    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    texte = texte_cv(cv)
    if mise_en_page == "colonnes":
        coupe = texte.index("Expérience professionnelle")
        haut, bas = texte[:coupe], texte[coupe:]
        coupe_comp = bas.index("Compétences")
        page.draw_rect(fitz.Rect(0, 0, 190, 842), color=None, fill=(0.9, 0.93, 0.97))
        page.insert_textbox(fitz.Rect(20, 40, 180, 820), haut + "\n" + bas[coupe_comp:], fontsize=9)
        page.insert_textbox(fitz.Rect(210, 40, 570, 820), bas[:coupe_comp], fontsize=10)
    else:
        taille = 8 if mise_en_page == "dense" else 10
        page.insert_textbox(fitz.Rect(50, 40, 545, 820), texte, fontsize=taille)
    if mise_en_page == "scan":
        image = page.get_pixmap(dpi=110).tobytes("png")
        doc = fitz.open()
        doc.new_page(width=595, height=842).insert_image(fitz.Rect(0, 0, 595, 842), stream=image)
    return doc.tobytes()


def _lire_pdf(data: bytes) -> tuple[str, bytes | None]:
    """Texte du PDF, ou image PNG de la page 1 s'il n'a pas de texte (scan)."""
    import pymupdf as fitz

    doc = fitz.open(stream=data, filetype="pdf")
    texte = "\n".join(doc[i].get_text() for i in range(doc.page_count)).strip()
    return (texte, None) if texte else ("", doc[0].get_pixmap(dpi=110).tobytes("png"))


def prompt_import() -> str:
    """Prompt d'import de production, lu dans main.py sans l'importer
    (l'import de main charge le .env du dépôt, qui pointe sur la prod)."""
    arbre = ast.parse((REPO / "backend" / "main.py").read_text(encoding="utf-8"))
    for noeud in arbre.body:
        if isinstance(noeud, ast.Assign) and any(
            getattr(t, "id", "") == "_CV_IMPORT_SYSTEM_PROMPT" for t in noeud.targets
        ):
            return ast.literal_eval(noeud.value).strip()
    raise RuntimeError("_CV_IMPORT_SYSTEM_PROMPT introuvable dans backend/main.py")


# --- Exécution ---


class FauxClient:
    """Faux Gemini et faux Claude (mode à blanc) : renvoie ``reponse``, tokens ~ 4 caractères."""

    def __init__(self) -> None:
        self.reponse = "{}"
        self.messages = SimpleNamespace(create=self._claude)
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._claude))
        self.models = SimpleNamespace(generate_content=self._gemini)

    def _claude(self, **params):
        usage = SimpleNamespace(
            input_tokens=len(str(params["messages"])) // 4,
            output_tokens=len(self.reponse) // 4,
            cache_creation_input_tokens=0,
            cache_read_input_tokens=0,
        )
        content = [SimpleNamespace(type="text", text=self.reponse)]
        return SimpleNamespace(content=content, usage=usage, stop_reason="end_turn")

    def _gemini(self, **kwargs):
        usage = SimpleNamespace(
            prompt_token_count=len(str(kwargs["contents"])) // 4,
            candidates_token_count=len(self.reponse) // 4,
        )
        return SimpleNamespace(text=self.reponse, usage_metadata=usage)


def _regler(usages: tuple[str, ...], candidat: str) -> None:
    for usage in usages:
        if candidat == "gemini":
            os.environ.pop(f"LLM_{usage.upper()}", None)
        else:
            os.environ[f"LLM_{usage.upper()}"] = candidat


def _appel(journal: list, usage: str, candidat: str, faire) -> tuple[object, dict]:
    debut = len(journal)
    provider, model = llm.model_for(usage)
    t0 = perf_counter()
    try:
        sortie, erreur = faire(), None
    except llm.LLMError as exc:
        sortie, erreur = None, exc.kind
    lignes = journal[debut:]
    return sortie, {
        "candidat": candidat,
        "modele": f"{provider}:{model}",
        "latence_s": round(perf_counter() - t0, 2),
        "tokens_in": sum(row["inp"] for row in lignes),
        "tokens_out": sum(row["out"] for row in lignes),
        "cout_usd": sum(row["cost_usd"] for row in lignes),
        "erreur": erreur,
    }


def executer(journal: list, candidats, usages=("adapt", "import"), limite=None, faux=None):
    """Lance les cas sur chaque candidat. ``journal`` reçoit l'usage relevé par llm.py ;
    l'environnement (clés, faux clients) est préparé par l'appelant."""
    cas = json.loads(CAS.read_text(encoding="utf-8"))
    cvs = {c["id"]: c for c in cas["cvs"]}
    offres = {o["id"]: o for o in cas["offres"]}
    resultats = []
    if "adapt" in usages:
        for cv_id, offre_id in cas["paires"][:limite]:
            cv, offre = cvs[cv_id], offres[offre_id]
            prompt = _build_user_prompt(cv, offre, None)
            for candidat in candidats:
                _regler(("adapt",), candidat)
                if faux:
                    faux.reponse = json.dumps(_reponse_fidele_adapt(cv, offre), ensure_ascii=False)
                sortie, mesure = _appel(
                    journal,
                    "adapt",
                    candidat,
                    lambda p=prompt: llm.generate_json(
                        "adapt", p, schema=ADAPT_SCHEMA, system=SYSTEM_PROMPT
                    ),
                )
                mesure.update(usage="adapt", cas=f"{cv_id}+{offre_id}")
                resultats.append({**mesure, **mesurer_adaptation(cv, offre, sortie)})
    if "import" in usages:
        systeme = prompt_import()
        for item in cas["imports"][:limite]:
            cv = cvs[item["cv"]]
            texte, image = _lire_pdf(pdf_cv(cv, item["mise_en_page"]))
            usage = "vision" if image else "import"
            for candidat in candidats:
                _regler((usage,), candidat)
                if faux:
                    faux.reponse = json.dumps({"cv": cv, "layout_hints": {}}, ensure_ascii=False)
                if image:
                    pieces = [llm.Attachment(image, "image/png")]
                    prompt = "Le CV est l'image jointe (scan sans texte). Extrais-le."
                else:
                    pieces, prompt = [], "Texte du CV :\n\n" + texte[:8000]
                sortie, mesure = _appel(
                    journal,
                    usage,
                    candidat,
                    lambda u=usage, p=prompt, a=pieces: llm.generate_json(
                        u, p, system=systeme, attachments=a
                    ),
                )
                mesure.update(usage="import", cas=f"{item['cv']}:{item['mise_en_page']}")
                resultats.append({**mesure, **mesurer_import(cv, sortie)})
    return resultats


def _reponse_fidele_adapt(cv: dict, offre: dict) -> dict:
    return {
        "resume": cv["resume"],
        "experiences": [
            {
                "id": e["id"],
                "bullet_points": filled_bullets(e["bullet_points"])[:MAX_BULLETS_PER_EXPERIENCE],
            }
            for e in cv["experiences"]
        ],
        "mots_cles_cache": " ".join(offre["mots_cles_extraits"]),
        "poste_offre": offre["titre"],
    }


# --- Résumé ---


def _moy(values) -> float | None:
    values = [float(v) for v in values]
    return mean(values) if values else None


def stats(rows: list[dict]) -> dict:
    """Agrégats d'un candidat sur un usage (taux entre 0 et 1)."""
    ok = [r for r in rows if r.get("json_ok")]
    adapt = rows[0]["usage"] == "adapt"
    return {
        "cas": len(rows),
        "json": _moy(r.get("json_ok", False) for r in rows),
        "champs": _moy(r["ids_ok"] if adapt else r["champs"] for r in ok),
        "inventions": sum(bool(r["inventions"]) for r in ok),
        "a4": _moy(r["a4_ok"] for r in ok) if adapt else None,
        "mots_cles": _moy(r["mots_cles"] for r in ok) if adapt else None,
        "latence": _moy(r["latence_s"] for r in rows),
        "cout": _moy(r["cout_usd"] for r in rows),
        "erreurs": sum(bool(r["erreur"]) for r in rows),
    }


def pret(s: dict, base: dict) -> list[str]:
    """Raisons pour lesquelles le candidat n'est pas prêt face à Gemini (vide = prêt)."""
    raisons = []
    if s["json"] < 1 or s["erreurs"]:
        raisons.append("JSON invalide ou erreur")
    if s["inventions"] > base["inventions"]:
        raisons.append("plus d'inventions que Gemini")
    if (s["champs"] or 0) < (base["champs"] or 0) - 0.02:
        raisons.append("moins de champs conservés")
    if s["a4"] is not None and s["a4"] < (base["a4"] or 0):
        raisons.append("dépasse plus souvent l'A4")
    if s["mots_cles"] is not None and s["mots_cles"] < (base["mots_cles"] or 0) - 0.05:
        raisons.append("reprend moins de mots-clés")
    return raisons


def _p(x) -> str:
    return "-" if x is None else f"{round(100 * x)} %"


def resumer(resultats: list[dict], a_blanc: bool) -> str:
    lignes = []
    if a_blanc:
        lignes.append(
            "> Mode à blanc : faux clients, chiffres sans valeur (vérifie seulement le banc).\n"
        )
    for usage in ("adapt", "import"):
        rows = [r for r in resultats if r["usage"] == usage]
        if not rows:
            continue
        par_candidat = {
            c: stats([r for r in rows if r["candidat"] == c])
            for c in dict.fromkeys(r["candidat"] for r in rows)
        }
        lignes += [
            f"## {usage}\n",
            "| Candidat | Cas | JSON valide | Champs conservés | Cas avec invention | A4 | Mots-clés | Latence moy. | Coût moy./appel |"
            " Erreurs | Prêt ? |",
            "|---|---|---|---|---|---|---|---|---|---|---|",
        ]
        base = par_candidat.get("gemini")
        for candidat, s in par_candidat.items():
            if candidat == "gemini" or base is None:
                avis = "référence"
            else:
                avis = "; ".join(pret(s, base)) or "oui"
            cellules = [
                candidat,
                str(s["cas"]),
                _p(s["json"]),
                _p(s["champs"]),
                str(s["inventions"]),
                _p(s["a4"]),
                _p(s["mots_cles"]),
                f"{s['latence']:.1f} s",
                f"{s['cout']:.5f} $",
                str(s["erreurs"]),
                avis,
            ]
            lignes.append("| " + " | ".join(cellules) + " |")
        lignes.append("")
    lignes += [
        "## Détail par cas\n",
        "| Usage | Cas | Modèle | JSON | Inventions | Ajouts hors CV | Erreur |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in resultats:
        lignes.append(
            f"| {r['usage']} | {r['cas']} | {r['modele']} | {'oui' if r.get('json_ok') else 'non'} | "
            f"{', '.join(r.get('inventions', [])) or '-'} | {', '.join(r.get('ajouts_non_sources', [])) or '-'} | "
            f"{r['erreur'] or '-'} |"
        )
    return "\n".join(lignes) + "\n"


def charger_cles(chemin: Path) -> dict[str, str]:
    """Clés du fichier ``KEY=valeur`` (seulement ANTHROPIC_API_KEY et GEMINI_API_KEY)."""
    cles = {}
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        nom, sep, valeur = ligne.partition("=")
        nom = nom.strip().removeprefix("export ").strip()
        if sep and nom in CLES:
            cles[nom] = valeur.strip().strip("'\"")
    return cles


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--a-blanc", action="store_true", help="faux clients, aucune clé")
    parser.add_argument("--cles", type=Path, default=CLES_DEFAUT, help="fichier des clés")
    parser.add_argument(
        "--modeles", default=",".join(CANDIDATS_DEFAUT), help="candidats séparés par des virgules"
    )
    parser.add_argument("--usages", default="adapt,import")
    parser.add_argument("--limite", type=int, default=None, help="nombre de cas par usage")
    parser.add_argument("--out", type=Path, default=None, help="fichier Markdown du résumé")
    args = parser.parse_args(argv)
    candidats = [c.strip() for c in args.modeles.split(",") if c.strip()]

    journal: list[dict] = []

    def relever(uid, op, inp, out, **kw):
        journal.append({"inp": inp, "out": out, **kw})
        return kw.get("cost_usd") or 0.0

    # Jamais les clés ni les LLM_* du shell ou du .env : seulement celles du banc.
    env = {k: v for k, v in os.environ.items() if k not in CLES and not k.startswith("LLM_")}
    with ExitStack() as stack:
        stack.enter_context(mock.patch.dict(os.environ, env, clear=True))
        stack.enter_context(mock.patch.object(llm, "ensure_budget", lambda _uid: None))
        stack.enter_context(mock.patch.object(db, "record_gemini_usage", relever))
        faux = None
        if args.a_blanc:
            faux = FauxClient()
            os.environ.update({k: "a-blanc" for k in CLES})
            stack.enter_context(mock.patch.object(llm, "_anthropic_client", lambda: faux))
            stack.enter_context(mock.patch.object(config, "gemini_client", lambda _key: faux))
        else:
            if not args.cles.is_file():
                print(f"Fichier de clés introuvable : {args.cles}", file=sys.stderr)
                return 2
            cles = charger_cles(args.cles)
            vides = [k for k in CLES if not cles.get(k)]
            if vides:
                print(f"Clés vides dans {args.cles} : {', '.join(vides)}", file=sys.stderr)
                return 2
            os.environ.update(cles)
        resultats = executer(journal, candidats, tuple(args.usages.split(",")), args.limite, faux)
    texte = resumer(resultats, args.a_blanc)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(texte, encoding="utf-8")
    print(texte)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
