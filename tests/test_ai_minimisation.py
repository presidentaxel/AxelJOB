"""AXE-1545 : l'IA ne reçoit ni coordonnées ni photo, et le résultat reste identique."""

from __future__ import annotations

import io
import json
import sys
import types
from unittest.mock import patch

import pytest

from backend.services import adapter, letter_generator
from backend.services.ai_minimisation import mask_contacts, restore, restore_cv_contacts

EMAIL = "jeanne.exemple@exemple.fr"
TEL = "06 12 34 56 78"
TEL_INTL = "+33 6 12 34 56 78"
LINKEDIN = "https://www.linkedin.com/in/jeanne-exemple"
SITE = "www.jeanne-exemple.fr"
CV_TEXT = (
    f"Jeanne Exemple\nChargée de projet\n{EMAIL} | {TEL} | {LINKEDIN}\n"
    f"Portfolio : {SITE}.\nExpériences\n2019 - 2021 Chargée de projet, Société Test\n"
    f"Joignable aussi au {TEL_INTL} ou {EMAIL}\n"
)
SECRETS = (EMAIL, TEL, TEL_INTL, LINKEDIN, SITE, "linkedin.com")


def _assert_no_contacts(sent: str) -> None:
    for value in SECRETS:
        assert value not in sent


# --- Masquage ---


def test_mask_contacts_removes_contacts_and_restore_gives_back_the_text():
    masked, mapping = mask_contacts(CV_TEXT)
    _assert_no_contacts(masked)
    assert "2019 - 2021" in masked  # une plage d'années n'est pas un téléphone
    assert masked.count("[EMAIL_1]") == 2  # même valeur, même marqueur
    assert restore(masked, mapping) == CV_TEXT


def test_mask_contacts_keeps_text_without_contacts():
    text = "Résumé : 5 ans d'expérience, budget de 1 200 000 euros, 2015-2020."
    assert mask_contacts(text) == (text, {})


def test_restore_walks_dicts_and_lists():
    mapping = {"[EMAIL_1]": EMAIL}
    assert restore({"a": ["x [EMAIL_1]"], "b": 3}, mapping) == {"a": [f"x {EMAIL}"], "b": 3}


def test_restore_cv_contacts_fills_contacts_lost_by_the_ai():
    _, mapping = mask_contacts(CV_TEXT)
    cv = restore_cv_contacts({"prenom": "Jeanne", "email": "", "telephone": None}, mapping)
    assert (cv["email"], cv["telephone"], cv["linkedin"]) == (EMAIL, TEL, LINKEDIN)


# --- Import de CV (texte) ---


def _fake_parse(sent: list[str]):
    def parse(text, user_id, generate_json, fallback_full=None):
        sent.append(text)
        # L'IA recopie les marqueurs dans les champs, comme elle recopiait les valeurs.
        cv_markers = {
            "prenom": "Jeanne",
            "nom": "Exemple",
            "email": "[EMAIL_1]",
            "telephone": "[TEL_1]",
            "linkedin": "[LIEN_1]",
            "resume": "Portfolio : [LIEN_2]",
        }
        return cv_markers, {}, {"source": "test"}

    return parse


def test_import_sends_no_contacts_and_returns_the_same_cv():
    from backend import main

    sent: list[str] = []
    with patch("backend.services.cv_import_semantic.parse_cv_by_sections", _fake_parse(sent)):
        cv, _hints, _meta = main._parse_cv_import_with_ai(CV_TEXT, None)
    _assert_no_contacts(sent[0])
    assert "Jeanne Exemple" in sent[0]  # le nom reste (l'IA doit le trouver)
    assert (cv["email"], cv["telephone"], cv["linkedin"]) == (EMAIL, TEL, LINKEDIN)
    assert cv["resume"] == f"Portfolio : {SITE}"


# --- Faux client Gemini ---


class _FakeGemini:
    def __init__(self, reply: str):
        self.sent: list = []
        self.reply = reply
        self.models = self

    def generate_content(self, model, contents, config=None):
        self.sent.append(contents)
        return types.SimpleNamespace(text=self.reply, usage_metadata=None)


@pytest.fixture
def gemini_key(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "cle-de-test")


CV = {
    "prenom": "Jeanne",
    "nom": "Exemple",
    "email": EMAIL,
    "telephone": TEL,
    "titre_professionnel": "Chargée de projet",
    "resume": "Pilotage de projets.",
    "experiences": [{"id": "exp_1", "poste": "Cheffe", "entreprise": "Société Test"}],
}
NO_GUARD = (lambda uid: None, lambda uid, op, r: None)


# --- Lettre de motivation ---


def test_letter_sends_no_name_nor_contacts_and_puts_the_name_back(gemini_key):
    fake = _FakeGemini("Je soussignée [PRENOM] [NOM], candidate au poste.")
    with (
        patch.object(letter_generator, "gemini_client", return_value=fake),
        patch.object(letter_generator, "_gemini_usage_guard", return_value=NO_GUARD),
    ):
        corps = letter_generator.generer_corps_lettre(CV, "Offre", "Cheffe", "Société Test")
    sent = fake.sent[0]
    for value in ("Jeanne", "Exemple", EMAIL, TEL):
        assert value not in sent
    assert corps == "Je soussignée Jeanne Exemple, candidate au poste."


# --- Plan d'adaptation ---


def test_adapt_plan_sends_no_name_and_puts_it_back(gemini_key):
    reply = json.dumps(
        {
            "steps": [{"id": "rewrite_resume", "title": "Résumé", "reason": "Pour [PRENOM]"}],
            "assistant_message": "Bonjour [PRENOM] [NOM] !",
        }
    )
    fake = _FakeGemini(reply)
    offre = {"titre": "Cheffe", "entreprise": "Société Test", "description_brute": "Offre"}
    with (
        patch.object(adapter, "gemini_client", return_value=fake),
        patch.object(adapter, "_gemini_usage_guard", return_value=NO_GUARD),
    ):
        out = adapter.plan_adaptation_todo(CV, offre)
    for value in ("Jeanne", "Exemple", EMAIL, TEL):
        assert value not in fake.sent[0]
    assert out["assistant_message"] == "Bonjour Jeanne Exemple !"
    assert out["steps"][0]["reason"] == "Pour Jeanne"


# --- LinkedIn ---


def test_linkedin_text_sends_no_contacts_and_puts_them_back():
    from backend import main

    sent: list[str] = []

    def fake_generate(usage, prompt, **kwargs):
        sent.append(prompt)
        return "Cheffe de projet. Contact : [EMAIL_1]"

    changes = [{"field": "resume", "linkedin_value": f"Cheffe de projet, écrivez-moi : {EMAIL}"}]
    with (
        patch.object(main.llm, "generate_text", fake_generate),
        patch.object(main, "ensure_budget"),
        patch.object(main, "save_cv_base"),
    ):
        cv = main._apply_linkedin_changes_with_ai({}, changes, None)
    assert EMAIL not in sent[0]
    assert cv["resume"] == f"Cheffe de projet. Contact : {EMAIL}"


# --- Vision (import PDF sans mise en page) ---


def _pdf_with_photo() -> bytes:
    fitz = pytest.importorskip("fitz")
    from PIL import Image

    photo = Image.new("RGB", (200, 200), "white")
    for x in range(0, 200, 20):  # damier très contrasté : détails d'un visage
        for y in range(0, 200, 20):
            if (x + y) // 20 % 2:
                photo.paste((0, 0, 0), (x, y, x + 20, y + 20))
    buf = io.BytesIO()
    photo.save(buf, "PNG")
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(fitz.Rect(35, 40, 135, 140), stream=buf.getvalue())
    page.insert_text((190, 70), "Jeanne Exemple", fontsize=26)
    page.insert_text((190, 100), EMAIL, fontsize=10)
    return doc.tobytes()


def test_vision_image_is_tiny_and_photo_is_blurred():
    from PIL import Image, ImageStat

    from backend.services import cv_import_layout_vision as vision

    pdf = _pdf_with_photo()
    sent = Image.open(io.BytesIO(vision.pdf_first_page_to_jpeg_bytes(pdf)))
    assert max(sent.size) <= vision.VISION_MAX_LONG_SIDE
    # En grand, la zone photo n'a plus de détail (damier fondu en gris).
    big = Image.open(io.BytesIO(vision._rasterize_with_pymupdf(pdf, 72, 10_000)))
    photo_zone = big.crop((45, 50, 125, 130)).convert("L")
    assert ImageStat.Stat(photo_zone).stddev[0] < 30


def test_vision_receives_only_the_reduced_image(monkeypatch):
    """La vision ne reçoit que l'image passée par le route (réduite), rien d'autre du CV."""
    from backend.services import cv_import_layout_vision as vision

    jpeg = vision.pdf_first_page_to_jpeg_bytes(_pdf_with_photo())
    fake = _FakeGemini('{"template_match": "modern", "confidence": 0.9}')
    monkeypatch.setenv("GEMINI_API_KEY", "cle-de-test")
    monkeypatch.setattr(vision, "gemini_client", lambda key: fake)
    monkeypatch.setitem(
        sys.modules,
        "backend.gemini_usage",
        types.SimpleNamespace(ensure_budget=lambda uid: None, usage_from_response=lambda r: (0, 0)),
    )
    _, detection = vision.parse_cv_design_from_vision(jpeg)
    image_part, prompt = fake.sent[0]
    assert image_part.inline_data.data == jpeg
    assert EMAIL not in prompt
    assert detection["template_match"] == "modern"
