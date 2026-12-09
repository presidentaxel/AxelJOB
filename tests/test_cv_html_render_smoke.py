"""Smoke integration: render_cv_html() via fichier template (minimal)."""

import json
import unittest
from pathlib import Path

from backend.cv_html_render import render_cv_html


def _sample_cv(path: Path) -> dict:
    payload = json.loads(path.read_text(encoding="utf-8"))
    payload["mots_cles_cache"] = "Python Kubernetes"
    return payload


class TestCvHtmlRenderSmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        repo = Path(__file__).resolve().parents[1]
        cls.cv_path = repo / "docs" / "examples" / "cv_base_vierge.json"

    def test_render_minimal_preview_includes_markup(self):
        cv = _sample_cv(self.cv_path)
        html = render_cv_html(
            cv,
            for_preview=True,
            for_pdf=False,
            template_id="minimal",
        )
        low = html.lower()
        self.assertIn("<body", low)
        # Jinja rend au moins une structure CV / preview
        self.assertTrue("cv-preview" in low or "minimal" in low or "resume" in low or "cv" in low)

    def test_render_with_highlight_base(self):
        cv = _sample_cv(self.cv_path)
        base = {**cv, "resume": "Ancienne version"}
        cv["resume"] = "Nouvelle version avec plus de détail."
        html = render_cv_html(
            cv,
            base_cv=base,
            highlight_changes=True,
            for_preview=True,
            for_pdf=False,
            template_id="minimal",
        )
        self.assertIn("cv-changed", html)

    def test_english_output_uses_english_section_titles(self):
        cv = {
            "prenom": "Ada",
            "nom": "Lovelace",
            "langue": "en",
            "titre_professionnel": "Risk Analyst",
            "resume": "Risk analyst with three years of experience in portfolio management.",
            "experiences": [
                {
                    "id": "exp_1",
                    "poste": "Risk Analyst",
                    "entreprise": "Banque Demo",
                    "date_debut": "Jan 2022",
                    "date_fin": "Present",
                    "bullet_points": ["Managed market limit monitoring for the trading team."],
                }
            ],
        }
        html = render_cv_html(cv, for_preview=True, template_id="classic")
        self.assertIn("PROFESSIONAL EXPERIENCE", html)
        self.assertIn('lang="en"', html)
        self.assertNotIn("EXPÉRIENCE PROFESSIONNELLE", html)

    def test_language_stamp_does_not_change_font_css(self):
        opts = {
            "font": "Georgia",
            "font_size_name": 16,
            "font_size_title": 11,
            "font_size_section": 10,
            "font_size_body": 11,
            "font_size_bullet": 10,
        }
        cv_fr = {
            "prenom": "Ada",
            "nom": "Lovelace",
            "langue": "fr",
            "titre_professionnel": "Analyste risque",
            "resume": "Analyste risque avec trois ans d'expérience.",
            "experiences": [
                {
                    "id": "exp_1",
                    "poste": "Analyste risque",
                    "entreprise": "Banque Demo",
                    "bullet_points": ["Pilotage du suivi des limites."],
                }
            ],
        }
        cv_en = {
            **cv_fr,
            "langue": "en",
            "titre_professionnel": "Risk Analyst",
            "resume": "Risk analyst with three years of experience.",
            "experiences": [
                {
                    **cv_fr["experiences"][0],
                    "poste": "Risk Analyst",
                    "bullet_points": ["Led market limit monitoring."],
                }
            ],
        }
        html_fr = render_cv_html(
            cv_fr,
            for_preview=True,
            template_id="classic",
            template_options=opts,
        )
        html_en = render_cv_html(
            cv_en,
            for_preview=True,
            template_id="classic",
            template_options=opts,
        )

        def _override_root(html: str) -> str:
            marker = "<style>:root {\n"
            start = html.find(marker)
            self.assertGreaterEqual(start, 0)
            end = html.find("</style>", start)
            return html[start:end]

        self.assertEqual(_override_root(html_fr), _override_root(html_en))
        self.assertIn("--cv-font-heading: Georgia, 'Times New Roman', serif;", html_fr)
        self.assertIn("--cv-fs-body: 11.0pt;", html_fr)
        self.assertIn("--cv-fs-name: 16.0pt;", html_fr)

    def test_pdf_minimal_still_renders(self):
        cv = _sample_cv(self.cv_path)
        html = render_cv_html(
            cv,
            for_preview=True,
            for_pdf=True,
            template_id="minimal",
        )
        self.assertIn("<body", html.lower())

    def test_empty_leading_cards_do_not_drop_filled_tail(self):
        """Une carte vide en tête ne doit pas consommer le quota avant le filtre."""
        experiences = [{"id": "empty", "poste": "", "entreprise": "", "bullet_points": ["", ""]}]
        experiences += [
            {
                "id": f"e{i}",
                "poste": "Poste",
                "entreprise": f"Org{i:02d}",
                "bullet_points": ["fait"],
            }
            for i in range(15)
        ]
        formations = [{"id": "empty", "diplome": "", "etablissement": ""}]
        formations += [
            {"id": f"f{i}", "diplome": f"Diplome{i:02d}", "etablissement": "Ecole"}
            for i in range(8)
        ]
        projets = [{"id": "empty", "nom": "", "description": ""}]
        projets += [
            {"id": f"p{i}", "nom": f"Projet{i:02d}", "description": "desc"} for i in range(5)
        ]
        cv = {
            "prenom": "Ada",
            "nom": "Lovelace",
            "experiences": experiences,
            "formations": formations,
            "projets": projets,
        }
        html = render_cv_html(cv, for_preview=True, template_id="minimal")
        self.assertIn("Org14", html)
        self.assertIn("Diplome07", html)
        self.assertIn("Projet04", html)


if __name__ == "__main__":
    unittest.main()


class TestAutresSectionTitle(unittest.TestCase):
    """AXE-1025 : le titre de la section « Autres » est personnalisable."""

    def _cv(self, **extra):
        repo = Path(__file__).resolve().parents[1]
        cv = _sample_cv(repo / "docs" / "examples" / "cv_base_vierge.json")
        cv["competences"] = {**(cv.get("competences") or {}), "autres": ["Piano", "Permis B"]}
        return {**cv, **extra}

    def test_custom_title_in_minimal_and_classic(self):
        cv = self._cv(autres_titre="Centres d’intérêt")
        minimal = render_cv_html(cv, for_preview=True, template_id="minimal")
        classic = render_cv_html(cv, for_preview=True, template_id="classic")
        self.assertIn("Centres d’intérêt", minimal)
        self.assertIn("CENTRES D’INTÉRÊT", classic)
        self.assertNotIn(">AUTRES<", classic)

    def test_default_title_without_custom(self):
        classic = render_cv_html(self._cv(), for_preview=True, template_id="classic")
        self.assertIn(">AUTRES<", classic)

    def test_title_is_escaped(self):
        html = render_cv_html(self._cv(autres_titre="<b>x</b>"), template_id="minimal")
        self.assertNotIn("<b>x</b>", html)


class TestMotsClesAtsOption(unittest.TestCase):
    """Bloc mots-clés ATS : désactivé par défaut, affiché seulement si l'option vaut ``True``."""

    CV = {
        "prenom": "Ada",
        "nom": "Lovelace",
        "resume": "Analyste.",
        "mots_cles_cache": "Zyxkwatsmarker Kubernetes",
    }

    def _render(self, template_id, template_options=None, for_pdf=False):
        return render_cv_html(
            dict(self.CV),
            for_preview=True,
            for_pdf=for_pdf,
            template_id=template_id,
            template_options=template_options,
        )

    def test_absent_option_hides_block_in_preview_and_pdf(self):
        for tid in ("classic", "minimal", "modern"):
            for for_pdf in (False, True):
                html = self._render(tid, for_pdf=for_pdf)
                self.assertNotIn("Zyxkwatsmarker", html, (tid, for_pdf))
                self.assertNotIn('class="mots-cles-ats-invisible"', html, (tid, for_pdf))

    def test_explicit_true_keeps_block(self):
        for for_pdf in (False, True):
            html = self._render("classic", {"show_mots_cles_ats": True}, for_pdf=for_pdf)
            self.assertIn("Zyxkwatsmarker", html)
            self.assertIn('class="mots-cles-ats-invisible"', html)

    def test_explicit_false_hides_block(self):
        html = self._render("classic", {"show_mots_cles_ats": False})
        self.assertNotIn("Zyxkwatsmarker", html)

    def test_custom_template_default_true_stays_hidden(self):
        from unittest import mock

        from backend import template_registry

        meta = {"options": [{"key": "show_mots_cles_ats", "type": "boolean", "default": True}]}
        with mock.patch.object(template_registry, "get_template", return_value=meta):
            self.assertFalse(
                template_registry.resolve_options("custom-x", None)["show_mots_cles_ats"]
            )
            self.assertTrue(
                template_registry.resolve_options("custom-x", {"show_mots_cles_ats": True})[
                    "show_mots_cles_ats"
                ]
            )
