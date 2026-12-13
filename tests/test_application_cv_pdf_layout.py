"""AXE-1419 : le PDF du CV depuis la fiche candidature suit la mise en page libre."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import db, main
from backend.services.adapter import apply_tweaks_to_cv

LAYOUT = {
    "version": 3,
    "adapted": True,
    "pages": [{"id": "page-1", "blocks": [{"id": "b1", "type": "text"}]}],
}
PDF = (b"%PDF-neuf", "cv.pdf")


def _payload(**extra):
    return {
        "poste": "Dev",
        "entreprise": "Acme",
        "template_id": "beta",
        "full_cv": {"prenom": "A", "layout": LAYOUT},
        **extra,
    }


class TestApplicationCanvasLayout(unittest.TestCase):
    def test_only_beta_with_blocks(self):
        self.assertEqual(main._application_canvas_layout(_payload()), LAYOUT)
        self.assertIsNone(main._application_canvas_layout(_payload(template_id="bold")))
        for layout in (None, {}, {"pages": []}, {"pages": [{"blocks": []}]}):
            payload = _payload(full_cv={"layout": layout})
            self.assertIsNone(main._application_canvas_layout(payload), layout)

    def test_frozen_text_needs_the_adapted_mark(self):
        for block_type in ("text", "title"):
            frozen = {"pages": [{"blocks": [{"type": block_type, "content": "Texte du profil"}]}]}
            self.assertIsNone(main._application_canvas_layout(_payload(full_cv={"layout": frozen})))
            marked = {**frozen, "adapted": True}
            self.assertEqual(
                main._application_canvas_layout(_payload(full_cv={"layout": marked})), marked
            )
        semantic = {"pages": [{"blocks": [{"type": "experiences"}]}]}
        self.assertEqual(
            main._application_canvas_layout(_payload(full_cv={"layout": semantic})), semantic
        )

    def test_adaptation_alone_leaves_frozen_text_unchanged(self):
        """Pourquoi l'éditeur doit renvoyer la mise en page : le serveur ne la recale pas."""
        layout = {"pages": [{"blocks": [{"type": "text", "content": "Résumé du profil"}]}]}
        merged = apply_tweaks_to_cv(
            {"resume": "Résumé du profil", "layout": layout}, {"resume": "X"}
        )
        self.assertEqual(merged["resume"], "X")
        self.assertEqual(merged["layout"], layout)

    def test_pdf_is_rendered_from_the_layout(self):
        with (
            patch(
                "backend.services.layout_renderer.render_html", return_value="<p>libre</p>"
            ) as canvas,
            patch.object(main, "_render_cv_html") as classic,
            patch(
                "backend.services.generator.generer_pdf_bytes_from_html", return_value=PDF
            ) as to_pdf,
        ):
            self.assertEqual(main._build_cv_pdf_for_application(_payload(), None), PDF)
        self.assertEqual(canvas.call_args.args[1], LAYOUT)
        self.assertEqual(to_pdf.call_args.args[0], "<p>libre</p>")
        classic.assert_not_called()

    def test_editor_and_application_render_the_same_html(self):
        payload = _payload()
        body = main.PdfBody(cv=payload["full_cv"], layout=LAYOUT, template_id="beta")
        with (
            patch.object(main, "_get_user_id", return_value=None),
            patch(
                "backend.services.generator.generer_pdf_bytes_from_html", return_value=PDF
            ) as to_pdf,
        ):
            main._cv_pdf_bytes_same_as_download(None, body)
            main._build_cv_pdf_for_application(payload, None)
        editor, application = (c.args[0] for c in to_pdf.call_args_list)
        self.assertEqual(application, editor)


class TestPatchKeepsLayout(unittest.TestCase):
    def _saved_full_cv(self, full_cv):
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "get_adaptation", return_value=_payload()),
            patch.object(main, "update_adaptation", return_value=_payload()) as update,
            patch.object(main, "USE_SUPABASE", False),
        ):
            main.api_application_update(
                None, "adapt_1", main.ApplicationUpdateBody(full_cv=full_cv)
            )
        return update.call_args.args[1]["full_cv"]

    def test_cv_edit_without_layout_keeps_the_saved_one(self):
        cv = {"prenom": "B", "experiences": [{"poste": "Dev"}]}
        unmarked = {k: v for k, v in LAYOUT.items() if k != "adapted"}
        self.assertEqual(self._saved_full_cv(cv), {**cv, "layout": unmarked})

    def test_painted_layout_stays_marked_without_structured_experiences(self):
        self.assertEqual(self._saved_full_cv({"prenom": "B"}), {"prenom": "B", "layout": LAYOUT})

    def test_editor_layout_is_saved_and_marked_as_adapted(self):
        sent = {
            "version": 3,
            "pages": [
                {
                    "id": "page-1",
                    "blocks": [
                        {
                            "id": "b1",
                            "type": "text",
                            "x": 10,
                            "y": 10,
                            "w": 80,
                            "h": 8,
                            "content": "Texte adapté",
                        }
                    ],
                }
            ],
        }
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "get_adaptation", return_value=_payload()),
            patch.object(main, "update_adaptation", return_value=_payload()) as update,
            patch.object(main, "USE_SUPABASE", False),
        ):
            main.api_application_update(
                None, "adapt_1", main.ApplicationUpdateBody(canvas_layout=sent)
            )
        saved = update.call_args.args[1]["full_cv"]["layout"]
        self.assertIs(saved["adapted"], True)
        self.assertEqual(saved["pages"][0]["blocks"][0]["content"], "Texte adapté")


class TestStoredPdfLifecycle(unittest.TestCase):
    """Avec stockage : PDF régénéré à l'arrivée de la mise en page, PDF joint conservé."""

    def _run(self, **extra):
        profile_text = {"id": "b1", "type": "text", "x": 10, "y": 10, "w": 80, "h": 8}
        stored: dict[str, bytes] = {}

        def fake_pdf(html, *args, **kwargs):
            return (b"%PDF-libre" if "Texte recale" in html else b"%PDF-classique"), "cv.pdf"

        def fake_upload(uid, adaptation_id, doc_type, data):
            stored[doc_type] = data
            return "url"

        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(db, "ADAPTATIONS_DIR", Path(tmp)),
            patch.object(db, "_get_supabase", return_value=None),
            patch.object(main, "USE_SUPABASE", True),
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "_apply_user_photo_for_pdf", side_effect=lambda cv, uid: cv),
            patch.object(main, "upload_application_doc", side_effect=fake_upload),
            patch.object(
                main, "download_application_doc_bytes", side_effect=lambda u, a, t: stored.get(t)
            ),
            patch("backend.services.generator.generer_pdf_bytes_from_html", side_effect=fake_pdf),
        ):
            layout = {
                "version": 3,
                "pages": [{"id": "p", "blocks": [{**profile_text, "content": "Texte profil"}]}],
            }
            stored["cv"] = b"%PDF-enregistre"
            db.save_adaptation(
                "adapt_1",
                _payload(pdf_cv_stored=True, full_cv={"prenom": "A", "layout": layout}, **extra),
                user_id="u1",
            )

            def download():
                return main.api_application_download_cv(None, "adapt_1").body

            def patch_app(**body):
                main.api_application_update(None, "adapt_1", main.ApplicationUpdateBody(**body))

            seen = [download()]
            adapted = {
                "version": 3,
                "pages": [{"id": "p", "blocks": [{**profile_text, "content": "Texte recale"}]}],
            }
            patch_app(canvas_layout=adapted)
            seen.append(download())
            patch_app(full_cv={"prenom": "B", "experiences": [{"poste": "Dev"}]})
            seen.append(download())
        return seen

    def test_generated_pdf_follows_the_layout(self):
        self.assertEqual(self._run(), [b"%PDF-enregistre", b"%PDF-libre", b"%PDF-classique"])

    def test_uploaded_pdf_survives_the_layout_update(self):
        seen = self._run(pdf_cv_uploaded=True)
        self.assertEqual(seen[:2], [b"%PDF-enregistre", b"%PDF-enregistre"])


class TestDownloadCv(unittest.TestCase):
    def _download(self, payload):
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "get_adaptation", return_value=payload),
            patch.object(main, "download_application_doc_bytes", return_value=b"%PDF-stocke"),
            patch.object(main, "_build_cv_pdf_for_application", return_value=PDF) as build,
        ):
            response = main.api_application_download_cv(None, "adapt_1")
        return response.body, build.called

    def test_old_classic_snapshot_of_a_canvas_cv_is_regenerated(self):
        self.assertEqual(self._download(_payload(pdf_cv_stored=True)), (PDF[0], True))

    def test_canvas_snapshot_and_user_upload_are_served(self):
        for flag in ("pdf_cv_canvas", "pdf_cv_uploaded"):
            payload = _payload(pdf_cv_stored=True, **{flag: True})
            self.assertEqual(self._download(payload), (b"%PDF-stocke", False), flag)

    def test_classic_template_still_serves_the_stored_pdf(self):
        payload = _payload(pdf_cv_stored=True, template_id="bold")
        self.assertEqual(self._download(payload), (b"%PDF-stocke", False))

    def test_detail_does_not_preview_a_stale_pdf(self):
        payload = _payload(pdf_cv_stored=True, pdf_cv_url="https://exemple/cv.pdf")
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "get_adaptation", return_value=payload),
            patch.object(main, "USE_SUPABASE", False),
        ):
            out = main.api_application_get(None, "adapt_1")
        self.assertFalse(out["pdf_cv_stored"])
        self.assertNotIn("pdf_cv_url", out)


if __name__ == "__main__":
    unittest.main()
