"""Vérifie la présence et le contenu minimal des CSS WeasyPrint (pdf_export/)."""

import unittest
from pathlib import Path


class TestPdfExportAssets(unittest.TestCase):
    def setUp(self) -> None:
        self.root = Path(__file__).resolve().parent.parent
        self.pdf_export = self.root / "pdf_export"

    def test_css_files_exist(self) -> None:
        for name in (
            "weasyprint_cv_layout.css",
            "weasyprint_cv_export.css",
            "weasyprint_custom_template.css",
        ):
            path = self.pdf_export / name
            self.assertTrue(path.is_file(), f"manquant: {path}")

    def test_export_css_has_dedup_marker(self) -> None:
        text = (self.pdf_export / "weasyprint_cv_export.css").read_text(encoding="utf-8")
        self.assertIn("/*cv-bot-pdf-export*/", text)

    def test_weasyprint_module_loads_bundle(self) -> None:
        import backend.cv_pdf_weasyprint as wp

        self.assertIn('id="cv-bot-pdf-export-layout"', wp.PDF_EXPORT_LAYOUT_STYLE)
        self.assertIn('id="cv-bot-pdf-export-align"', wp.PDF_EXPORT_ALIGN_STYLE)
        self.assertIn("@page", wp.PDF_EXPORT_ALIGN_STYLE)
        self.assertIn("@page", wp.PDF_EXPORT_CUSTOM_BASE_STYLE)

    def test_templates_sans_google_fonts(self) -> None:
        """AXE-1547 : les modèles chargent leurs polices depuis le front, pas Google."""
        for path in sorted((self.root / "templates").glob("*/template.*")):
            text = path.read_text(encoding="utf-8")
            self.assertNotIn("fonts.googleapis.com", text, path)
            self.assertNotIn("fonts.gstatic.com", text, path)
        fonts = self.root / "frontend" / "public" / "fonts"
        css = (fonts / "cv-fonts.css").read_text(encoding="utf-8")
        for name in ("inter-latin-wght-normal.woff2", "plus-jakarta-sans-latin-wght-normal.woff2"):
            self.assertIn(f"/fonts/{name}", css)
            self.assertTrue((fonts / name).is_file(), name)

    def test_export_pdf_embarque_les_polices_sans_reseau(self) -> None:
        """L'@import du modèle est retiré, les polices locales sont inlinées en data-URL."""
        import backend.cv_pdf_weasyprint as wp
        from backend.cv_html_render import render_cv_html

        html = render_cv_html({"prenom": "A", "nom": "B"}, for_pdf=True, template_id="modern")
        self.assertIn("/fonts/cv-fonts.css", html)
        out = wp.prepare_cv_html_for_weasyprint(html, template_id="modern")
        self.assertNotIn("@import", out)
        self.assertNotIn("googleapis", out)
        self.assertIn('id="cv-bot-pdf-export-fonts"', out)
        self.assertEqual(out.count("font/ttf;base64,"), 7)
        self.assertIn("font-family:'Plus Jakarta Sans';font-weight:800", out)


if __name__ == "__main__":
    unittest.main()
