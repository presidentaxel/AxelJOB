"""Tests export Word CV (AXE-330) — sémantique + layout-aware."""

from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from docx import Document
from docx.oxml.ns import qn

from backend.services.ai_content_marking import AI_CONTENT_MENTION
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
    assert doc.core_properties.keywords == AI_CONTENT_MENTION  # AXE-1637

    # Vrais styles Word : rubriques en Titre 1, puces natives, polices portées par les styles
    # (aucune police forcée par run, hors nom en mise en page libre), pour que changer la police
    # d'un style change tout le CV.
    paragraphs = list(doc.paragraphs)
    for table in doc.tables:
        for cell in table._cells:
            paragraphs.extend(cell.paragraphs)
    styles_used = {p.style.name for p in paragraphs}
    assert {"Heading 1", "List Bullet"} <= styles_used
    heading_fonts = doc.styles["Heading 1"].element.rPr.find(qn("w:rFonts"))
    assert heading_fonts is None or heading_fonts.get(qn("w:asciiTheme")) is None
    skip = 1 if layout else 0
    assert all(r.font.name is None for p in paragraphs[skip:] for r in p.runs)

    # Ordre de lecture : rien en zone de texte flottante ni dans l'en-tête / pied de page.
    assert not doc.element.body.xpath(".//w:txbxContent")
    for section in doc.sections:
        assert not "".join(p.text for p in section.header.paragraphs + section.footer.paragraphs)

    text = extract_text_from_docx_bytes(raw)
    for needle in ("Ada Lovelace", "Babbage", "Londres", "Machine analytique", "Maths"):
        assert needle in text
    assert text.index("Ada Lovelace") < text.index("Babbage") < text.index("Machine analytique")
    if layout is None:
        # AXE-1298 : même ordre de lecture que le PDF du modèle (HTML rendu).
        html_text = _pdf_html_text(template_id)
        needles = [n for n in ("Pionnière", "Babbage", "Machine analytique", "1835", "Algo")]
        assert sorted(needles, key=text.index) == sorted(needles, key=html_text.index)


def _pdf_html_text(template_id: str) -> str:
    import re

    from backend.cv_html_render import render_cv_html

    cv = {**_sample_cv(), "experiences": [{**_sample_cv()["experiences"][0], "lieu": "Londres"}]}
    html = render_cv_html(cv, for_preview=True, for_pdf=True, template_id=template_id)
    html = re.sub(r"(?s)<(style|head)\b.*?</\1>", " ", html)
    return re.sub(r"<[^>]+>", " ", html)


# --- AXE-1298 : DOCX fidèle au modèle classique choisi ---


def _xml(raw: bytes, part: str = "word/document.xml") -> str:
    import zipfile

    return zipfile.ZipFile(BytesIO(raw)).read(part).decode("utf-8")


def test_template_docx_follows_user_options():
    raw = cv_to_docx_bytes(
        _sample_cv(),
        template_id="bold",
        template_options={"accent_color": "#123456", "header_color": "#654321", "font": "Inter"},
    )
    doc_xml = _xml(raw)
    assert 'w:fill="654321"' in doc_xml  # bandeau
    assert 'w:color="123456"' in doc_xml or 'w:val="123456"' in doc_xml  # accent
    styles = Document(BytesIO(raw)).styles
    # Polices web remplacées par une police de Word : Inter -> Arial, Plus Jakarta Sans -> Calibri.
    assert styles["Police des titres"].font.name == "Arial"
    assert styles["Normal"].font.name == "Calibri"


def test_template_docx_keeps_georgia_and_uses_template_layout():
    raw = cv_to_docx_bytes(_sample_cv(), template_id="executive")
    doc = Document(BytesIO(raw))
    assert doc.styles["Heading 1"].font.name == "Georgia"
    assert doc.styles["Normal"].font.name == "Arial"
    # Bandeau puis colonnes principale / droite, dans des tableaux (pas de zone de texte).
    assert [len(t.columns) for t in doc.tables] == [1, 2]
    assert "wps:wsp" in _xml(raw, "word/header1.xml")  # colonne teintée pleine hauteur


def test_template_docx_hides_sections_like_the_pdf():
    cv = {**_sample_cv(), "formations": [{"diplome": "Maths"}, {"diplome": "Physique"}]}
    raw = cv_to_docx_bytes(cv, template_id="minimal", selection_a4={"formation_indices": [1]})
    text = extract_text_from_docx_bytes(raw)
    assert "Physique" in text
    assert "Maths" in text  # compétence technique
    assert text.count("Maths") == 1


def test_custom_template_keeps_semantic_docx():
    raw = cv_to_docx_bytes(_sample_cv(), template_id="custom_abc")
    assert not Document(BytesIO(raw)).tables
    assert "EXPÉRIENCES" in extract_text_from_docx_bytes(raw)


# --- Photo (AXE-1299) ------------------------------------------------------------------------


def _photo_jpeg(size: tuple[int, int] = (300, 400)) -> bytes:
    from PIL import Image

    buf = BytesIO()
    Image.new("RGB", size, "#3366cc").save(buf, "JPEG")
    return buf.getvalue()


def _pictures(raw: bytes) -> list:
    """(largeur, hauteur) en pt des images en ligne ; aucune image flottante."""
    doc = Document(BytesIO(raw))
    body = doc.element.body
    assert not list(body.iter(qn("wp:anchor")))
    return [
        (round(int(e.get("cx")) / 12700, 1), round(int(e.get("cy")) / 12700, 1))
        for e in body.iter(qn("wp:extent"))
    ]


def test_framed_photo_png_round_crop_with_border():
    from PIL import Image

    from backend.services.docx_photo import framed_photo_png

    png = framed_photo_png(_photo_jpeg(), 54, 54, circle=True, border=(2.25, "#ff0000"))
    img = Image.open(BytesIO(png)).convert("RGBA")
    w, h = img.size
    assert (w, h) == (225, 225)  # 54 pt à 300 dpi
    assert img.getpixel((0, 0))[3] == 0  # coin hors du cercle : transparent
    center = img.getpixel((w // 2, h // 2))
    assert all(abs(a - b) <= 3 for a, b in zip(center[:3], (0x33, 0x66, 0xCC), strict=True))
    assert img.getpixel((w // 2, 3))[:3] == (255, 0, 0)  # bordure


def test_framed_photo_png_rounded_rect_keeps_block_ratio():
    from PIL import Image

    from backend.services.docx_photo import framed_photo_png

    png = framed_photo_png(_photo_jpeg(), 72, 36, radius_pt=9)
    img = Image.open(BytesIO(png))
    assert img.size == (300, 150)
    assert img.getpixel((0, 0))[3] == 0  # coin arrondi
    assert img.getpixel((150, 0))[3] == 255  # bord droit, non arrondi


@pytest.mark.parametrize(
    "template_id", ["bold", "classic", "creative", "elegant", "executive", "modern"]
)
def test_template_docx_has_round_photo_like_the_pdf(template_id):
    raw = cv_to_docx_bytes(
        _sample_cv(),
        template_id=template_id,
        template_options={"photo_size": 80},
        photo=_photo_jpeg(),
    )
    assert _pictures(raw) == [(60.0, 60.0)]  # 80 px
    # La photo ne change pas le texte lu par un ATS.
    assert extract_text_from_docx_bytes(raw) == extract_text_from_docx_bytes(
        cv_to_docx_bytes(_sample_cv(), template_id=template_id)
    )


def test_template_docx_photo_follows_option():
    photo = _photo_jpeg()
    hidden = cv_to_docx_bytes(
        _sample_cv(), template_id="bold", template_options={"show_photo": False}, photo=photo
    )
    assert _pictures(hidden) == []
    assert _pictures(cv_to_docx_bytes(_sample_cv(), template_id="minimal", photo=photo)) == []


def test_layout_docx_photo_block_uses_block_size_and_shape():
    layout = _two_column_layout()
    layout["pages"][0]["blocks"].append(
        {
            "id": "ph1",
            "type": "photo",
            "x": 10,
            "y": 45,
            "w": 40,
            "h": 30,
            "style": {"shape": "circle", "photo_border": "accent"},
        }
    )
    raw = cv_to_docx_bytes(_sample_cv(), layout, photo=_photo_jpeg())
    side = round(30 * 72 / 25.4, 1)
    assert _pictures(raw) == [(side, side)]  # cercle : plus petit côté du bloc
    # La photo reste dans la colonne de gauche, avant les compétences.
    left = Document(BytesIO(raw)).tables[0].rows[0].cells[0]
    assert left._tc.xpath(".//w:drawing")
    assert (
        cv_to_docx_bytes(_sample_cv(), layout)
        and _pictures(cv_to_docx_bytes(_sample_cv(), layout)) == []
    )


@pytest.mark.parametrize(
    "url",
    [
        "https://evil.example.com/photo.jpg",
        "https://licdn.com.evil.example/photo.jpg",
        "https://evil-licdn.com/photo.jpg",
        "http://media.licdn.com/photo.jpg",  # HTTP refusé
        "https://media.licdn.com:8443/photo.jpg",
        "https://licdn.com/photo.jpg",  # hôte hors liste
        "https://unknown.licdn.com/photo.jpg",
        "https://user@media.licdn.com.evil.example/photo.jpg",
    ],
)
def test_linkedin_photo_refuses_other_domains_without_request(url):
    from backend.services.docx_photo import fetch_linkedin_photo

    with patch("requests.get") as get:
        assert fetch_linkedin_photo(url) is None
    get.assert_not_called()


class _Ctx:
    def __init__(self, resp):
        self.resp = resp

    def __enter__(self):
        return self.resp

    def __exit__(self, *exc):
        return False


def _resp(status=200, headers=None, body=b""):
    return _Ctx(
        SimpleNamespace(
            status_code=status,
            headers=headers or {},
            is_redirect=status in (301, 302, 303, 307, 308),
            iter_content=lambda _size: iter([body]),
        )
    )


def test_linkedin_photo_downloads_image_and_blocks_foreign_redirect():
    from backend.services.docx_photo import fetch_linkedin_photo

    url = "https://media.licdn.com/dms/image/photo.jpg"
    with patch(
        "requests.get", return_value=_resp(headers={"Content-Type": "image/jpeg"}, body=b"img")
    ) as get:
        assert fetch_linkedin_photo(url) == b"img"
    assert get.call_args.args[0] == url
    assert get.call_args.kwargs["allow_redirects"] is False
    assert get.call_args.kwargs["timeout"]

    redirect = _resp(302, {"Location": "https://evil.example.com/x.jpg"})
    with patch("requests.get", return_value=redirect) as get:
        assert fetch_linkedin_photo(url) is None
    assert get.call_count == 1

    with patch(
        "requests.get", return_value=_resp(headers={"Content-Type": "text/html"}, body=b"<html>")
    ):
        assert fetch_linkedin_photo(url) is None
    big = b"x" * (5 * 1024 * 1024 + 1)
    with patch(
        "requests.get", return_value=_resp(headers={"Content-Type": "image/jpeg"}, body=big)
    ):
        assert fetch_linkedin_photo(url) is None


@pytest.mark.parametrize(
    "value,expected",
    [
        ("rgb(10, 20, 30)", (10, 20, 30, 255)),
        ("RGBA(10,20,30,0.5)", (10, 20, 30, 128)),
        ("#fff", (255, 255, 255, 255)),
        ("rgb((1,2,3)", None),
        ("rgb(" + "(" * 5000, None),
        ("rgb(1,2)", None),
    ],
)
def test_parse_css_color(value, expected):
    from backend.services.docx_photo import parse_css_color

    assert parse_css_color(value) == expected
