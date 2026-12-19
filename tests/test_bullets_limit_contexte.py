"""AXE-1656 : jusqu'à 5 puces par expérience et champ « Contexte » utilisé (rendu + adaptation)."""

import json
import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend.config import MAX_BULLETS_PER_EXPERIENCE
from backend.cv_html_render import render_cv_html
from backend.services import adapter
from backend.services.cv_docx_templates import TEMPLATE_IDS, _display_data
from backend.services.cv_select_a4 import apply_selection_to_cv

REPO = Path(__file__).resolve().parents[1]


def _cv(n_bullets: int = 6, contexte: str = "Agence fictive de 30 personnes") -> dict:
    return {
        "prenom": "Camille",
        "nom": "Exemple",
        "titre_professionnel": "Chargée de projet",
        "resume": "Chargée de projet avec cinq ans d'expérience.",
        "experiences": [
            {
                "id": "exp_1",
                "poste": "Chargée de projet",
                "entreprise": "Société Démo",
                "date_debut": "2021",
                "date_fin": "2024",
                "contexte": contexte,
                "bullet_points": [f"Puce numéro {k}" for k in range(1, n_bullets + 1)],
            }
        ],
    }


def test_front_and_back_share_the_same_limit():
    src = (REPO / "frontend" / "src" / "constants.js").read_text(encoding="utf-8")
    m = re.search(r"export const MAX_BULLETS_PER_EXPERIENCE = (\d+);", src)
    assert m and int(m.group(1)) == MAX_BULLETS_PER_EXPERIENCE == 5


@pytest.mark.parametrize("template_id", sorted(TEMPLATE_IDS))
def test_render_shows_4th_and_5th_bullet_but_not_6th(template_id):
    html = render_cv_html(_cv(), for_preview=True, template_id=template_id)
    assert "Puce numéro 4" in html
    assert "Puce numéro 5" in html
    assert "Puce numéro 6" not in html


@pytest.mark.parametrize("template_id", sorted(TEMPLATE_IDS))
def test_contexte_shown_only_when_filled(template_id):
    html = render_cv_html(_cv(), for_preview=True, template_id=template_id)
    assert 'class="exp-contexte"' in html
    assert "Agence fictive de 30 personnes" in html
    empty = render_cv_html(_cv(contexte="  "), for_preview=True, template_id=template_id)
    assert 'class="exp-contexte"' not in empty


def test_word_keeps_five_bullets():
    d = _display_data(_cv(), None)
    assert d["experiences"][0]["bullets"] == [f"Puce numéro {k}" for k in range(1, 6)]


def test_selection_a4_allows_up_to_five_bullets():
    # shortcut: _build_select_prompt plante avant ce ticket (enumerate(...)[:12]), son prompt n'est
    # pas testé ici ; à tester quand la sélection A4 sera réparée.
    out = apply_selection_to_cv(
        _cv(), {"experience_ids": ["exp_1"], "experience_bullets": {"exp_1": 9}}
    )
    assert len(out["experiences"][0]["bullet_points"]) == MAX_BULLETS_PER_EXPERIENCE


class _FakeClient:
    """Faux client Claude : enregistre consigne système et prompt, renvoie une réponse fixe."""

    def __init__(self, payload: dict):
        self.prompts: list[str] = []
        self.messages = SimpleNamespace(create=self._create)
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))
        self._text = json.dumps(payload, ensure_ascii=False)

    def _create(self, **params):
        prompt = params["messages"][0]["content"][-1]["text"]
        self.prompts.append(f"{params.get('system')}\n\n{prompt}")
        usage = SimpleNamespace(input_tokens=0, output_tokens=0)  # rien n'est écrit en base
        content = [SimpleNamespace(type="text", text=self._text)]
        return SimpleNamespace(content=content, usage=usage, stop_reason="end_turn")


@pytest.fixture
def fake_ai(monkeypatch):
    from backend import llm

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    monkeypatch.delenv("LLM_ADAPT", raising=False)
    monkeypatch.setattr(llm, "ensure_budget", lambda _uid: None)

    def install(payload: dict) -> _FakeClient:
        client = _FakeClient(payload)
        monkeypatch.setattr(llm, "_anthropic_client", lambda: client)
        return client

    return install


OFFRE = {"titre": "Chef de projet", "entreprise": "Entreprise Démo", "mots_cles_extraits": []}


def test_adaptation_sends_contexte_and_cuts_to_five(fake_ai):
    client = fake_ai(
        {
            "resume": "Résumé adapté.",
            "experiences": [
                {"id": "exp_1", "bullet_points": [f"Réécrite {k}" for k in range(1, 8)]}
            ],
            "mots_cles_cache": "projet",
            "poste_offre": "Chef de projet",
        }
    )
    tweaks = adapter.adapter_cv(_cv(n_bullets=7), OFFRE)
    assert "Agence fictive de 30 personnes" in client.prompts[0]
    assert "Rends au plus 5 bullet points" in client.prompts[0]
    assert tweaks["experiences"][0]["bullet_points"] == [f"Réécrite {k}" for k in range(1, 6)]


def test_adaptation_step_sends_contexte_and_cuts_to_five(fake_ai):
    client = fake_ai(
        {"experiences": [{"id": "exp_1", "bullet_points": [f"Réécrite {k}" for k in range(1, 8)]}]}
    )
    delta = adapter.adapter_cv_for_step(_cv(n_bullets=7), OFFRE, None, "rewrite_experiences")
    assert "Agence fictive de 30 personnes" in client.prompts[0]
    assert "Rends au plus 5 bullet points" in client.prompts[0]
    assert delta["experiences"][0]["bullet_points"] == [f"Réécrite {k}" for k in range(1, 6)]


def _docx_text(cv: dict, template_id: str) -> str:
    from io import BytesIO

    from docx import Document

    from backend.services.cv_docx_templates import build_template_docx

    doc = Document(BytesIO(build_template_docx(cv, template_id, None, None, "CV")))
    return "".join(doc.element.body.itertext())


@pytest.mark.parametrize("template_id", sorted(TEMPLATE_IDS))
def test_word_shows_contexte_only_when_filled(template_id):
    assert "Agence fictive de 30 personnes" in _docx_text(_cv(), template_id)
    # Contexte blanc : document identique à celui sans contexte (pas de ligne ni de « · » vide).
    assert _docx_text(_cv(contexte="  "), template_id) == _docx_text(_cv(contexte=""), template_id)
    assert " · " not in _docx_text(_cv(contexte=""), template_id)


def _cv_with_blanks() -> dict:
    cv = _cv()
    cv["experiences"][0]["bullet_points"] = [
        "",
        "Puce A",
        "   ",
        "Puce B",
        "Puce C",
        "",
        "Puce D",
        "Puce E",
        "Puce F",
    ]
    return cv


def test_cv_bullets_drops_blanks_then_keeps_five():
    from backend.config import cv_bullets

    assert cv_bullets(["", " ", "a", None, "b"]) == ["a", "b"]
    assert cv_bullets(_cv_with_blanks()["experiences"][0]["bullet_points"]) == [
        "Puce A",
        "Puce B",
        "Puce C",
        "Puce D",
        "Puce E",
    ]


@pytest.mark.parametrize("template_id", sorted(TEMPLATE_IDS))
def test_blank_bullets_never_rendered(template_id):
    html = render_cv_html(_cv_with_blanks(), for_preview=True, template_id=template_id)
    assert "Puce E" in html and "Puce F" not in html
    assert not re.search(r'<p class="bullet">-?\s*</p>', html)
    text = _docx_text(_cv_with_blanks(), template_id)
    assert "Puce E" in text and "Puce F" not in text


def test_blank_bullets_not_sent_to_ai(fake_ai):
    client = fake_ai({"resume": "R.", "experiences": [], "mots_cles_cache": "", "poste_offre": "P"})
    tweaks = adapter.adapter_cv(_cv_with_blanks(), OFFRE)
    sent = client.prompts[0]
    assert '"Puce F"' in sent and '"   "' not in sent and '""' not in sent
    # L'IA n'a rien renvoyé : on garde les 5 premiers points remplis du profil.
    assert tweaks["experiences"][0]["bullet_points"] == [
        "Puce A",
        "Puce B",
        "Puce C",
        "Puce D",
        "Puce E",
    ]


SEVEN_WITH_ONE_BLANK = ["P1", "P2", "  ", "P3", "P4", "P5", "P6"]
AI_SEVEN = {"experiences": [{"id": "exp_1", "bullet_points": [f"R{k}" for k in range(1, 8)]}]}


def _bullets_sent(prompt: str) -> list[str]:
    return re.findall(r'"(P\d)"', prompt)


def test_ai_gets_all_filled_bullets_and_output_is_cut_to_five(fake_ai):
    cv = _cv()
    cv["experiences"][0]["bullet_points"] = SEVEN_WITH_ONE_BLANK
    client = fake_ai({**AI_SEVEN, "resume": "R.", "mots_cles_cache": "", "poste_offre": "P"})
    tweaks = adapter.adapter_cv(cv, OFFRE)
    assert _bullets_sent(client.prompts[0]) == ["P1", "P2", "P3", "P4", "P5", "P6"]
    assert '"  "' not in client.prompts[0]
    assert tweaks["experiences"][0]["bullet_points"] == ["R1", "R2", "R3", "R4", "R5"]


def test_ai_step_gets_all_filled_bullets_and_output_is_cut_to_five(fake_ai):
    cv = _cv()
    cv["experiences"][0]["bullet_points"] = SEVEN_WITH_ONE_BLANK
    client = fake_ai(AI_SEVEN)
    delta = adapter.adapter_cv_for_step(cv, OFFRE, None, "rewrite_experiences")
    assert _bullets_sent(client.prompts[0]) == ["P1", "P2", "P3", "P4", "P5", "P6"]
    assert delta["experiences"][0]["bullet_points"] == ["R1", "R2", "R3", "R4", "R5"]
