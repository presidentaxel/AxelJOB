"""Marquage IA dans les métadonnées des CV et lettres exportés (AXE-1637, art. 50.2 règlement IA)."""

import sys
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pdfplumber
import pymupdf
import pytest
from docx import Document

from backend.services.ai_content_marking import AI_CONTENT_MENTION, mark_pdf_bytes
from backend.services.cv_docx_export import cv_to_docx_bytes


def _blank_pdf(text: str = "Bonjour") -> bytes:
    with pymupdf.open() as doc:
        doc.new_page().insert_text((72, 72), text)
        doc.set_metadata({"title": "CV - Ada Lovelace", "producer": "MoteurTest"})
        return doc.tobytes()


def _assert_marked(pdf: bytes) -> None:
    # Relu avec pdfplumber (autre lib que celle qui écrit) : Info + XMP.
    with pdfplumber.open(BytesIO(pdf)) as doc:
        assert doc.metadata["Creator"] == AI_CONTENT_MENTION
        assert doc.metadata["Keywords"] == AI_CONTENT_MENTION
        assert doc.pages[0].extract_text().strip() == "Bonjour"  # rien d'ajouté sur la page
    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        xmp = doc.get_xml_metadata()
    assert AI_CONTENT_MENTION in xmp
    assert "compositeWithTrainedAlgorithmicMedia" in xmp


def test_mark_pdf_keeps_existing_metadata():
    marked = mark_pdf_bytes(_blank_pdf())
    _assert_marked(marked)
    with pdfplumber.open(BytesIO(marked)) as doc:
        assert doc.metadata["Title"] == "CV - Ada Lovelace"
        assert doc.metadata["Producer"] == "MoteurTest"


def test_mark_pdf_returns_input_when_not_a_pdf():
    assert mark_pdf_bytes(b"pas un pdf") == b"pas un pdf"


@pytest.mark.parametrize("engine", ["weasyprint", "chromium"])
def test_cv_pdf_dispatch_marks_both_engines(engine, monkeypatch):
    from backend import cv_pdf_dispatch

    monkeypatch.setenv("CV_BOT_PDF_ENGINE", engine)
    with (
        patch(
            "backend.cv_pdf_weasyprint.html_to_cv_pdf_bytes",
            side_effect=AssertionError if engine == "chromium" else lambda *a, **k: _blank_pdf(),
        ),
        patch(
            "backend.cv_pdf_chromium.html_to_cv_pdf_bytes_chromium",
            side_effect=lambda *a, **k: _blank_pdf(),
        ),
    ):
        out = cv_pdf_dispatch.html_to_cv_pdf_bytes("<p>Bonjour</p>", Path("."), template_id=None)
    _assert_marked(out)


def test_letter_pdf_is_marked():
    # WeasyPrint ne tourne pas partout : on remplace le rendu par un PDF minimal.
    def _write_pdf(target, stylesheets=None):
        target.write(_blank_pdf())

    fake_weasyprint = SimpleNamespace(
        HTML=lambda **k: SimpleNamespace(write_pdf=_write_pdf), CSS=lambda **k: None
    )
    from backend.services.letter_generator import generer_lettre_pdf_bytes_from_corps

    with patch.dict(sys.modules, {"weasyprint": fake_weasyprint}):
        pdf, name = generer_lettre_pdf_bytes_from_corps(
            {"prenom": "Ada", "nom": "Lovelace"}, "Madame, Monsieur,", "Analyste", "Babbage"
        )
    assert name.endswith(".pdf")
    _assert_marked(pdf)


def test_semantic_docx_is_marked():
    cv = {"prenom": "Ada", "nom": "Lovelace", "resume": "Pionnière du calcul."}
    doc = Document(BytesIO(cv_to_docx_bytes(cv, template_id="custom_inconnu")))
    assert doc.core_properties.keywords == AI_CONTENT_MENTION
    assert doc.core_properties.comments == AI_CONTENT_MENTION
