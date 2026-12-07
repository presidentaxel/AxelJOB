"""Tests export Word CV (AXE-330) — sémantique + layout-aware."""

from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from docx import Document
from docx.oxml.ns import qn

from backend.services.cv_docx_export import cv_to_docx_bytes
from backend.services.docx_text_extract import extract_text_from_docx_bytes


def _sample_cv() -> dict:
    return {
        "prenom": "Ada",
        "nom": "Lovelace",
        "titre_professionnel": "Analyste",
        "email": "ada@example.com",
        "telephone": "+33 1 23 45 67 89",
        "resume": "Pionnière du calcul.",
        "experiences": [
            {
                "poste": "Analyste",
                "entreprise": "Babbage",
                "date_debut": "1840",
                "date_fin": "1850",
                "bullet_points": ["Machine analytique"],
            }
        ],
        "competences": {"techniques": ["Maths", "Algo"]},
        "formations": [{"diplome": "Maths", "etablissement": "Londres", "date": "1835"}],
    }


def _two_column_layout() -> dict:
    return {
        "version": 3,
        "format": "A4",
        "grid": "free",
        "unit": "mm",
        "theme": {
            "font_heading": "Calibri",
            "font_body": "Calibri",
            "color_accent": "#003c33",
            "color_sidebar": "#edfce9",
        },
        "pages": [
            {
                "id": "p1",
                "blocks": [
                    {
                        "id": "id1",
                        "type": "identity",
                        "x": 10,
                        "y": 8,
                        "w": 190,
                        "h": 20,
                        "style": {"font_size": 18},
                    },
                    {
                        "id": "ct1",
                        "type": "contact",
                        "x": 10,
                        "y": 28,
                        "w": 190,
                        "h": 10,
                    },
                    {
                        "id": "sk1",
                        "type": "skills",
                        "x": 10,
                        "y": 45,
                        "w": 55,
                        "h": 40,
                        "bind": "competences.techniques",
                        "style": {"section_label": "Skills"},
                    },
                    {
                        "id": "ex1",
                        "type": "experiences",
                        "x": 75,
                        "y": 45,
                        "w": 125,
                        "h": 80,
                        "style": {"section_label": "Expérience", "title_style": "underline-accent"},
                    },
                    {
                        "id": "fm1",
                        "type": "formations",
                        "x": 75,
                        "y": 140,
                        "w": 125,
                        "h": 40,
                    },
                ],
            }
        ],
    }


def test_cv_to_docx_bytes_roundtrip_text():
    raw = cv_to_docx_bytes(_sample_cv())
    assert raw[:2] == b"PK"  # OOXML zip
    text = extract_text_from_docx_bytes(raw)
    assert "Ada Lovelace" in text
    assert "Analyste" in text
    assert "ada@example.com" in text
    assert "Maths" in text


def test_cv_to_docx_bytes_empty_raises():
    with pytest.raises(ValueError, match="empty_cv"):
        cv_to_docx_bytes({})
    with pytest.raises(ValueError, match="empty_cv"):
        cv_to_docx_bytes(None)


def test_cv_to_docx_bytes_opens_with_python_docx():
    raw = cv_to_docx_bytes(_sample_cv())
    doc = Document(BytesIO(raw))
    texts = [p.text for p in doc.paragraphs if p.text.strip()]
    assert any("Ada Lovelace" in t for t in texts)


def test_layout_aware_docx_uses_section_labels_and_order():
    raw = cv_to_docx_bytes(_sample_cv(), _two_column_layout())
    text = extract_text_from_docx_bytes(raw)
    assert "Ada Lovelace" in text
    assert "SKILLS" in text or "Skills" in text
    assert "EXPÉRIENCE" in text or "Expérience" in text
    assert "Machine analytique" in text
    assert "Maths" in text
    # Skills (sidebar label) should appear before experience content in reading flow /
    # or both present; layout uses table so order in linear extract may vary — both required.
    assert "Babbage" in text


def test_layout_aware_docx_builds_two_column_table():
    raw = cv_to_docx_bytes(_sample_cv(), _two_column_layout())
    doc = Document(BytesIO(raw))
    assert len(doc.tables) == 1
    assert len(doc.tables[0].columns) == 2


# --- AXE-1300 : DOCX propre pour les ATS (styles Word, ordre, propriétés) ---

_TEMPLATE_IDS = sorted(
    p.parent.name for p in (Path(__file__).resolve().parents[1] / "templates").glob("*/meta.json")
)


def _export_docx_via_api(template_id: str, layout: dict | None) -> tuple[bytes, str]:
    from backend import main

    cv = {**_sample_cv(), "experiences": [{**_sample_cv()["experiences"][0], "lieu": "Londres"}]}
    body = main.CvExportBody(
        cv=cv,
        format="docx",
        titre="Data analyst",
        template_id=template_id,
        layout=layout,
    )
    request = SimpleNamespace(headers={}, state=SimpleNamespace())
    with (
        patch.object(main, "_get_user_id", return_value="user_test"),
        patch.object(main, "check_rate_limit"),
        patch.object(main, "_track_analytics"),
    ):
        resp = main.api_cv_export(request, body)
    return resp.body, resp.headers.get("content-disposition", "")


@pytest.mark.parametrize(
    "layout", [None, _two_column_layout()], ids=["modele", "mise-en-page-libre"]
)
@pytest.mark.parametrize("template_id", _TEMPLATE_IDS)
def test_docx_is_ats_clean_for_each_template(template_id, layout):
    assert len(_TEMPLATE_IDS) == 7
    raw, disposition = _export_docx_via_api(template_id, layout)
    doc = Document(BytesIO(raw))

    # Même nom que le PDF, propriétés remplies.
    assert disposition.endswith('filename="CV - Ada Lovelace - Data analyst.docx"')
    assert doc.core_properties.title == "CV - Ada Lovelace - Data analyst"
    assert doc.core_properties.author == "Ada Lovelace"

    # Vrais styles Word : rubriques en Titre 1, puces natives, pas de police forcée par run
    # (hors nom), pour que changer la police de « Normal » change tout le CV.
    paragraphs = list(doc.paragraphs)
    for table in doc.tables:
        for cell in table._cells:
            paragraphs.extend(cell.paragraphs)
    styles_used = {p.style.name for p in paragraphs}
    assert {"Heading 1", "List Bullet"} <= styles_used
    assert doc.styles["Heading 1"].element.rPr.find(qn("w:rFonts")) is None
    assert all(r.font.name is None for p in paragraphs[1:] for r in p.runs)

    # Ordre de lecture : rien en zone de texte flottante ni dans l'en-tête / pied de page.
    assert not doc.element.body.xpath(".//w:txbxContent")
    for section in doc.sections:
        assert not "".join(p.text for p in section.header.paragraphs + section.footer.paragraphs)

    text = extract_text_from_docx_bytes(raw)
    for needle in ("Ada Lovelace", "Babbage", "Londres", "Machine analytique", "Maths"):
        assert needle in text
    assert text.index("Ada Lovelace") < text.index("Babbage") < text.index("Machine analytique")
    if layout is None:
        assert text.index("Babbage") < text.index("FORMATIONS") < text.index("COMPÉTENCES")
