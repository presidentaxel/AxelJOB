"""AXE-1579 : import de CV, vision et photos jointes par le client commun, faux clients seulement."""

# Les fixtures de test_llm sont importées puis reçues en paramètres (F811 attendu).
# ruff: noqa: F811

from __future__ import annotations

import base64
from io import BytesIO
from pathlib import Path

import anthropic
import pytest
from fastapi import HTTPException
from PIL import Image
from test_llm import (  # noqa: F401
    FakeAnthropic,
    _api_error,
    _claude_response,
    fake_anthropic,
    fake_gemini,
    recorded,
)

from backend import config, main
from backend.services import adapt_context_docs as docs
from backend.services import cv_import_layout_vision as vision

SAMPLES = Path(__file__).resolve().parent / "fixtures" / "import_samples"
CV_JSON = '{"cv": {"nom": "Fictif", "titre_professionnel": "Data analyst"}}'
DESIGN_JSON = '{"template_match": "modern", "layout_style": "sidebar-left", "confidence": 0.9}'
CLAUDE = "anthropic:claude-sonnet-5-5"


def _image(fmt: str, size: tuple[int, int]) -> bytes:
    buf = BytesIO()
    Image.new("RGB", size, "white").save(buf, format=fmt)
    return buf.getvalue()


def _overloaded() -> FakeAnthropic:
    return FakeAnthropic(exc=_api_error(anthropic.APIStatusError, 529, "Overloaded"))


# --- Import de CV (texte extrait d'un PDF, d'un DOCX ou collé) ---


@pytest.mark.parametrize("setting", [None, CLAUDE])
def test_import_goes_through_the_client(
    recorded, fake_anthropic, fake_gemini, monkeypatch, setting
) -> None:
    if setting:
        monkeypatch.setenv("LLM_IMPORT", setting)
    fake_anthropic._response = _claude_response(CV_JSON)
    fake_gemini._text = CV_JSON
    parsed = main._parse_cv_text_with_ai("Camille Fictive\nData analyst", "u1")
    assert parsed["cv"]["nom"] == "Fictif"
    if setting:
        params = fake_anthropic.calls[0]
        assert params["max_tokens"] == 16000
        assert "temperature" not in params
        assert params["messages"][0]["content"][-1]["text"].endswith("Data analyst")
        assert fake_gemini.calls == []
    else:
        call = fake_gemini.calls[0]
        assert call["model"] == config.GEMINI_MODEL_IMPORT
        assert call["config"].temperature == 0.1
        assert fake_anthropic.calls == []
    assert [r["op"] for r in recorded] == ["import"]


def test_import_uses_the_fallback_model(recorded, fake_gemini, monkeypatch) -> None:
    """Claude surchargé : le modèle de secours (Gemini sans LLM_IMPORT_FALLBACK) répond."""
    monkeypatch.setenv("LLM_IMPORT", CLAUDE)
    monkeypatch.setattr("backend.llm._anthropic_client", _overloaded)
    fake_gemini._text = CV_JSON
    parsed = main._parse_cv_text_with_ai("CV fictif", "u1")
    assert parsed["cv"]["nom"] == "Fictif"
    assert fake_gemini.calls[0]["model"] == config.GEMINI_MODEL_IMPORT_FALLBACK
    assert [(r["op"], r["provider"]) for r in recorded] == [("import_fallback", "gemini")]


def test_import_failure_is_a_502(recorded, monkeypatch) -> None:
    monkeypatch.setenv("LLM_IMPORT", CLAUDE)
    monkeypatch.setenv("LLM_IMPORT_FALLBACK", "anthropic:claude-opus-5-5")
    monkeypatch.setattr("backend.llm._anthropic_client", _overloaded)
    with pytest.raises(HTTPException) as err:
        main._parse_cv_text_with_ai("CV fictif", "u1")
    assert err.value.status_code == 502


def test_import_sections_on_claude(recorded, fake_anthropic, monkeypatch) -> None:
    monkeypatch.setenv("LLM_IMPORT", CLAUDE)
    fake_anthropic._response = _claude_response(CV_JSON)
    text = "Camille Fictive\nEXPÉRIENCES\nData analyst, 2020-2024\nFORMATION\nMaster, 2019"
    cv, _hints, _meta = main._parse_cv_import_with_ai(text, "u1")
    assert cv
    assert fake_anthropic.calls
    assert {p["model"] for p in fake_anthropic.calls} == {"claude-sonnet-5-5"}


# --- Vision : page 1 du PDF en JPEG ---


@pytest.mark.parametrize("setting", [None, CLAUDE])
def test_vision_sends_page_one_as_jpeg(
    recorded, fake_anthropic, fake_gemini, monkeypatch, setting
) -> None:
    if setting:
        monkeypatch.setenv("LLM_VISION", setting)
    fake_anthropic._response = _claude_response(DESIGN_JSON)
    fake_gemini._text = DESIGN_JSON
    jpeg = vision.pdf_first_page_to_jpeg_bytes((SAMPLES / "01_single_column.pdf").read_bytes())
    assert jpeg and len(jpeg) < docs._CLAUDE_MAX_IMAGE_BYTES
    _none, detection = vision.parse_cv_design_from_vision(jpeg, "u1")
    assert detection["template_match"] == "modern"
    assert detection["source"] == "gemini_vision"  # contrat lu par le front
    if setting:
        content = fake_anthropic.calls[0]["messages"][0]["content"]
        assert [b["type"] for b in content] == ["image", "text"]
        assert content[0]["source"]["media_type"] == "image/jpeg"
    else:
        call = fake_gemini.calls[0]
        assert call["model"] == config.GEMINI_MODELS_VISION[0]
        assert call["contents"][1] == vision.CV_DESIGN_VISION_PROMPT
    assert [r["op"] for r in recorded] == ["vision"]


def test_vision_fallback_then_gives_up(recorded, fake_gemini, monkeypatch) -> None:
    monkeypatch.setenv("LLM_VISION", CLAUDE)
    monkeypatch.setattr("backend.llm._anthropic_client", _overloaded)
    fake_gemini._text = DESIGN_JSON
    _none, detection = vision.parse_cv_design_from_vision(b"\xff\xd8\xff", "u1")
    assert detection["template_match"] == "modern"
    assert fake_gemini.calls[0]["model"] == config.GEMINI_MODELS_VISION[1]

    monkeypatch.setenv("LLM_VISION_FALLBACK", "anthropic:claude-opus-5-5")
    assert vision.parse_cv_design_from_vision(b"\xff\xd8\xff", "u1") == (None, {})


# --- Pièces jointes de l'adaptation ---


@pytest.mark.parametrize("setting", [None, CLAUDE])
def test_context_photo_is_read(recorded, fake_anthropic, fake_gemini, monkeypatch, setting):
    if setting:
        monkeypatch.setenv("LLM_CONTEXT_DOCS", setting)
    fake_anthropic._response = _claude_response("Développeur React, CDI à Lyon")
    fake_gemini._text = "Développeur React, CDI à Lyon"
    png = _image("PNG", (40, 20))
    doc = docs.extract_adapt_context_document("offre.png", "image/png", png, "u1")
    assert doc["text"] == "Développeur React, CDI à Lyon"
    if setting:
        block = fake_anthropic.calls[0]["messages"][0]["content"][0]
        assert block["type"] == "image" and block["source"]["media_type"] == "image/png"
    else:
        assert fake_gemini.calls[0]["model"] == config.GEMINI_MODELS_VISION[0]
    assert [r["op"] for r in recorded] == ["context_docs"]


def test_context_photo_too_large_for_claude_is_shrunk(recorded, fake_anthropic, monkeypatch):
    monkeypatch.setenv("LLM_CONTEXT_DOCS", CLAUDE)
    fake_anthropic._response = _claude_response("Offre fictive de data analyst")
    tall = _image("PNG", (300, 9000))  # capture défilante : plus de 8000 px
    docs.extract_adapt_context_document("capture.png", "image/png", tall, "u1")
    block = fake_anthropic.calls[0]["messages"][0]["content"][0]
    assert block["source"]["media_type"] == "image/jpeg"
    sent = Image.open(BytesIO(base64.b64decode(block["source"]["data"])))
    assert max(sent.size) <= 4096


def test_heic_photo(recorded, fake_anthropic, fake_gemini, monkeypatch):
    heic = b"\x00\x00\x00\x18ftypheic" + b"0" * 16
    fake_gemini._text = "Offre fictive de data analyst"
    doc = docs.extract_adapt_context_document("IMG.HEIC", "image/heic", heic, "u1")
    assert doc["text"] == "Offre fictive de data analyst"
    assert fake_gemini.calls[0]["contents"][0].inline_data.mime_type == "image/heic"

    monkeypatch.setenv("LLM_CONTEXT_DOCS", CLAUDE)
    with pytest.raises(docs.AdaptContextDocError, match="JPEG ou PNG"):
        docs.extract_adapt_context_document("IMG.HEIC", "image/heic", heic, "u1")
    assert fake_anthropic.calls == []


@pytest.mark.parametrize(
    ("name", "mime"),
    [("01_single_column.pdf", "application/pdf"), ("04_single_column.docx", "")],
)
def test_context_pdf_and_docx_never_reach_the_ai(
    recorded, fake_anthropic, fake_gemini, monkeypatch, name, mime
):
    monkeypatch.setenv("LLM_CONTEXT_DOCS", CLAUDE)
    doc = docs.extract_adapt_context_document(name, mime, (SAMPLES / name).read_bytes(), "u1")
    assert doc["chars"] >= 8
    assert fake_anthropic.calls == [] and fake_gemini.calls == [] and recorded == []
