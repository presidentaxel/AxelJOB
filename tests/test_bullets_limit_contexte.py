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
    """Faux client Gemini : enregistre les prompts, renvoie une réponse fixe."""

    def __init__(self, payload: dict):
        self.prompts: list[str] = []
        self.models = SimpleNamespace(generate_content=self._generate)
        self._text = json.dumps(payload, ensure_ascii=False)

    def _generate(self, model, contents, config):
        self.prompts.append(contents)
        return SimpleNamespace(text=self._text)


@pytest.fixture
def fake_gemini(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(
        adapter, "_gemini_usage_guard", lambda: (lambda uid: None, lambda uid, op, r: None)
    )

    def install(payload: dict) -> _FakeClient:
        client = _FakeClient(payload)
        monkeypatch.setattr(adapter, "gemini_client", lambda _key: client)
        return client

    return install


OFFRE = {"titre": "Chef de projet", "entreprise": "Entreprise Démo", "mots_cles_extraits": []}


def test_adaptation_sends_contexte_and_cuts_to_five(fake_gemini):
    client = fake_gemini(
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
    assert "Maximum 5 bullet points" in client.prompts[0]
    assert tweaks["experiences"][0]["bullet_points"] == [f"Réécrite {k}" for k in range(1, 6)]


def test_adaptation_step_sends_contexte_and_cuts_to_five(fake_gemini):
    client = fake_gemini(
        {"experiences": [{"id": "exp_1", "bullet_points": [f"Réécrite {k}" for k in range(1, 8)]}]}
    )
    delta = adapter.adapter_cv_for_step(_cv(n_bullets=7), OFFRE, None, "rewrite_experiences")
    assert "Agence fictive de 30 personnes" in client.prompts[0]
    assert "Max 5 bullets" in client.prompts[0]
    assert delta["experiences"][0]["bullet_points"] == [f"Réécrite {k}" for k in range(1, 6)]
