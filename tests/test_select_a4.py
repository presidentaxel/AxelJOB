"""AXE-1657 : sélection A4 réparée, lancée seulement quand le CV adapté déborde, erreurs remontées."""

from __future__ import annotations

import fitz
import pytest

from backend import llm, main
from backend.gemini_usage import GeminiQuotaExceeded
from backend.services import cv_select_a4
from backend.services.cv_select_a4 import (
    _build_select_prompt,
    apply_selection_to_cv,
    pdf_page_fill,
)

OFFRE = {
    "titre": "Chef de projet",
    "entreprise": "Entreprise Démo",
    "mots_cles_extraits": ["Agile"],
}


def _cv() -> dict:
    exps = [
        {
            "id": f"exp_{k}",
            "poste": f"Poste {k}",
            "entreprise": f"Société Démo {k}",
            "contexte": f"Contexte fictif {k}",
            "bullet_points": [f"Point {k}.{j}" for j in range(1, 6)],
        }
        for k in range(1, 6)
    ]
    return {
        "prenom": "Camille",
        "nom": "Exemple",
        "email": "camille@exemple.fr",
        "telephone": "+33 6 00 00 00 00",
        "experiences": exps,
        "formations": [{"diplome": "Master démo"}, {"diplome": "Licence démo"}],
        "projets": [{"nom": "Projet démo"}],
        "competences": {"techniques": ["A", "B"], "langues": [{"langue": "Anglais"}]},
    }


def _pdf(pages: int, fill: float = 0.5) -> bytes:
    doc = fitz.open()
    for _ in range(pages):
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 842 * fill), "texte")
    return doc.tobytes()


SELECTION = {
    "experience_ids": ["exp_1", "exp_2", "exp_3", "exp_4", "exp_5"],
    "experience_bullets": {"exp_1": 4, "exp_2": 3, "exp_3": 3, "exp_4": 2, "exp_5": 2},
    "formation_indices": [0],
    "projet_indices": [],
    "competence_techniques": ["A"],
    "competence_logiciels": [],
    "certification_indices": [],
    "langue_indices": [0],
}


@pytest.fixture
def fake_ai(monkeypatch):
    calls: list[dict] = []

    def install(answer=SELECTION, exc: Exception | None = None):
        def fake_generate_json(usage, prompt, **kw):
            calls.append({"usage": usage, "prompt": prompt, **kw})
            if exc:
                raise exc
            return answer

        monkeypatch.setattr(llm, "generate_json", fake_generate_json)
        return calls

    return install


@pytest.fixture
def fake_pdf(monkeypatch):
    """PDF de 2 pages sans sélection, 1 page avec : aucun Chromium dans les tests."""
    rendered: list[dict] = []

    def build(payload, _uid):
        rendered.append(payload)
        return _pdf(1 if payload.get("selection_a4") else 2), "cv.pdf"

    monkeypatch.setattr(main, "_build_cv_pdf_for_application", build)
    return rendered


@pytest.fixture
def sentry(monkeypatch):
    events: list[dict] = []
    monkeypatch.setattr(main, "capture_adapt_gemini_failure", lambda **kw: events.append(kw))
    return events


def _payload() -> dict:
    return {"full_cv": _cv(), "template_id": "classic", "selection_a4": None}


def test_prompt_builds_with_ids_contexte_and_overflow():
    prompt = _build_select_prompt(_cv(), OFFRE, pages=1.3)
    assert '"id": "exp_5"' in prompt
    assert "Contexte fictif 1" in prompt
    assert "1.30 pages" in prompt
    assert "Chef de projet" in prompt
    # Expériences sans id : même repli dans le prompt et à l'application.
    cv = {"experiences": [{"poste": "Sans id", "bullet_points": ["a", "b"]}]}
    assert '"id": "exp_1"' in _build_select_prompt(cv, None)
    out = apply_selection_to_cv(
        cv, {"experience_ids": ["exp_1"], "experience_bullets": {"exp_1": 1}}
    )
    assert out["experiences"][0]["bullet_points"] == ["a"]


def test_page_fill_measures_overflow():
    assert pdf_page_fill(_pdf(1, 0.5)) == pytest.approx(0.5, abs=0.05)
    assert pdf_page_fill(_pdf(2, 0.3)) == pytest.approx(1.3, abs=0.05)
    blank_second = fitz.open(stream=_pdf(1, 0.98), filetype="pdf")
    blank_second.new_page(width=595, height=842)
    assert pdf_page_fill(blank_second.tobytes()) > 1


def test_overflowing_cv_gets_a_selection_that_fits(fake_ai, fake_pdf, sentry):
    calls = fake_ai()
    selection, reused = main._selection_a4_if_overflowing(_payload(), OFFRE, "u1")
    assert len(calls) == 1 and calls[0]["usage"] == "select_a4"
    assert "1.50 pages" in calls[0]["prompt"]
    assert selection["experience_bullets"]["exp_1"] == 4
    assert reused is None  # le CV change : le PDF sera rendu de nouveau
    fitted = main._build_cv_pdf_for_application({**_payload(), "selection_a4": selection}, "u1")
    assert fitz.open(stream=fitted[0], filetype="pdf").page_count == 1
    assert sentry == []


def test_no_ai_call_when_cv_fits(fake_ai, monkeypatch):
    calls = fake_ai()
    one_page = _pdf(1)
    monkeypatch.setattr(main, "_build_cv_pdf_for_application", lambda p, u: (one_page, "cv.pdf"))
    selection, reused = main._selection_a4_if_overflowing(_payload(), OFFRE, "u1")
    assert calls == [] and selection is None
    assert reused == one_page  # le PDF mesuré sert au snapshot, pas de second rendu


@pytest.mark.parametrize(
    "exc",
    [llm.LLMError("gemini_timeout", "timeout", "gemini", "m"), TypeError("bug")],
)
def test_ai_error_keeps_cv_and_reaches_sentry(fake_ai, fake_pdf, sentry, exc, caplog):
    fake_ai(exc=exc)
    selection, reused = main._selection_a4_if_overflowing(_payload(), OFFRE, "u1")
    assert selection is None and reused is not None
    assert len(sentry) == 1 and sentry[0]["exc"] is exc and sentry[0]["reason"] == "select_a4"
    assert "Point 1.1" not in caplog.text  # aucun contenu du CV dans les logs


def test_quota_keeps_cv_without_double_sentry(fake_ai, fake_pdf, sentry):
    fake_ai(exc=GeminiQuotaExceeded("quota"))
    selection, _ = main._selection_a4_if_overflowing(_payload(), OFFRE, "u1")
    assert selection is None and sentry == []


def test_invalid_answer_raises_unparseable(fake_ai):
    fake_ai(answer={"formation_indices": [0]})
    with pytest.raises(llm.LLMError) as err:
        cv_select_a4.select_cv_content_for_a4(_cv(), OFFRE, pages=1.4)
    assert err.value.kind == "gemini_unparseable"


def test_selection_never_empties_cv_and_keeps_identity():
    cv = _cv()
    out = apply_selection_to_cv(
        cv,
        {
            "experience_ids": ["inconnu"],
            "formation_indices": [],
            "langue_indices": [],
            "projet_indices": [],
        },
    )
    assert len(out["experiences"]) == 5  # aucune expérience retrouvée : rien n'est retiré
    assert out["formations"] == cv["formations"]
    assert out["competences"]["langues"] == cv["competences"]["langues"]
    assert out["projets"] == []  # section vide : masquée par les modèles
    for key in ("prenom", "nom", "email", "telephone"):
        assert out[key] == cv[key]


def test_selection_keeps_cv_order_and_first_points():
    out = apply_selection_to_cv(_cv(), {**SELECTION, "experience_ids": ["exp_3", "exp_1"]})
    assert [e["id"] for e in out["experiences"]] == ["exp_1", "exp_3"]
    assert out["experiences"][0]["bullet_points"] == [f"Point 1.{j}" for j in range(1, 5)]


def test_light_overflow_only_trims_experience_points(fake_ai):
    """Moins de 10 % de page en trop : l'IA ne peut retirer que des points d'expérience."""
    calls = fake_ai(answer={**SELECTION, "experience_ids": ["exp_1"]})
    sel = cv_select_a4.select_cv_content_for_a4(_cv(), OFFRE, pages=1.04)
    assert "il déborde à peine" in calls[0]["prompt"]
    assert sel["experience_ids"] == [f"exp_{k}" for k in range(1, 6)]
    assert set(sel) == {"experience_ids", "experience_bullets"}
    out = apply_selection_to_cv(_cv(), sel)
    assert out["projets"] == _cv()["projets"] and out["competences"] == _cv()["competences"]
    assert out["formations"] == _cv()["formations"]
    assert len(out["experiences"][4]["bullet_points"]) == 2
