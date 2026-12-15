"""CV guide (AXE-1654) : texte d'aide dans l'aperçu d'un CV vide, jamais dans le PDF ni les données."""

from __future__ import annotations

import copy
import re
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from backend import main
from backend.cv_html_render import render_cv_html
from backend.services import cv_guide

TEMPLATES = sorted(p.name for p in (Path(__file__).resolve().parents[1] / "templates").iterdir())
GUIDE_TEXTS = (
    "Prénom",
    "Titre du poste visé",
    "Compétence clé du métier",
    "Diplôme le plus récent",
    "résultat chiffré",
    "Une langue",
    "Une certification",
    "Un centre d",
)


class _FakeRequest:
    def __init__(self) -> None:
        self.headers = {}
        self.state = SimpleNamespace()
        self.query_params = {}


def _guides(html: str) -> list[str]:
    return re.findall(r'<span class="cv-guide">([^<]*)</span>', html)


FILLED_CV = {
    "prenom": "Ada",
    "nom": "Lovelace",
    "titre_professionnel": "Analyste",
    "experiences": [{"id": "e1", "poste": "Analyste", "entreprise": "Demo", "bullet_points": []}],
}


class TestCvGuide(unittest.TestCase):
    def test_empty_cv_shows_guide(self):
        html = render_cv_html({}, for_preview=True, template_id="minimal", guide=True)
        guides = _guides(html)
        for text in GUIDE_TEXTS:
            self.assertTrue(any(text in g for g in guides), text)
        self.assertIn(".cv-guide{", html)

    def test_guide_disappears_field_by_field(self):
        html = render_cv_html(
            {"prenom": "Ada", "competences": {"techniques": ["Python"]}},
            for_preview=True,
            template_id="minimal",
            guide=True,
        )
        guides = _guides(html)
        self.assertIn("Ada", html)
        self.assertNotIn("Prénom", guides)
        self.assertIn("Nom", guides)
        self.assertNotIn("Compétence clé du métier", guides)
        self.assertIn("Python", html)

    def test_guide_has_real_cv_density(self):
        guided = cv_guide.with_guide({})
        self.assertEqual(len(guided["experiences"]), 3)
        self.assertTrue(all(len(e["bullet_points"]) >= 2 for e in guided["experiences"]))
        self.assertEqual(len(guided["formations"]), 2)
        self.assertGreaterEqual(len(guided["competences"]["techniques"]), 6)

    def test_filled_cv_is_unchanged(self):
        for tid in TEMPLATES:
            with self.subTest(template=tid):
                plain = render_cv_html(copy.deepcopy(FILLED_CV), for_preview=True, template_id=tid)
                guided = render_cv_html(
                    copy.deepcopy(FILLED_CV), for_preview=True, template_id=tid, guide=True
                )
                self.assertEqual(plain, guided)

    def test_every_template_renders_guide_cleanly(self):
        for tid in TEMPLATES:
            with self.subTest(template=tid):
                html = render_cv_html({}, for_preview=True, template_id=tid, guide=True)
                self.assertNotIn("", html)
                self.assertNotIn("", html)
                self.assertTrue(_guides(html))
                self.assertNotIn("<span", re.search(r"<title>.*?</title>", html, re.S).group(0))

    def test_with_guide_does_not_mutate_input(self):
        cv = {"competences": {"langues": []}}
        cv_guide.with_guide(cv)
        self.assertEqual(cv, {"competences": {"langues": []}})

    def test_pdf_render_never_has_guide(self):
        html = render_cv_html({}, for_preview=True, for_pdf=True, template_id="minimal", guide=True)
        self.assertNotIn("cv-guide", html)
        self.assertNotIn("Prénom", html)

    def test_api_pdf_ignores_guide(self):
        captured = {}

        def _fake_pdf(html, *_a, **_k):
            captured["html"] = html
            return b"%PDF", "cv.pdf"

        body = main.PdfBody(cv={}, template_id="minimal", guide=True)
        with (
            patch.object(main, "_get_user_id", return_value=None),
            patch("backend.services.generator.generer_pdf_bytes_from_html", _fake_pdf),
        ):
            main._cv_pdf_bytes_same_as_download(_FakeRequest(), body)
        self.assertNotIn("cv-guide", captured["html"])
        self.assertNotIn("Prénom", captured["html"])

    def test_api_render_html_guide_only_on_request(self):
        with patch.object(main, "_get_user_id", return_value=None):
            off = main.api_render_html(
                _FakeRequest(), main.RenderHtmlBody(cv={}, template_id="minimal")
            )
            on = main.api_render_html(
                _FakeRequest(), main.RenderHtmlBody(cv={}, template_id="minimal", guide=True)
            )
        self.assertNotIn("cv-guide", off.body.decode())
        self.assertIn("cv-guide", on.body.decode())


if __name__ == "__main__":
    unittest.main()
