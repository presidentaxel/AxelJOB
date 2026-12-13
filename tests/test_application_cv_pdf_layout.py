"""AXE-1419 : le PDF du CV depuis la fiche candidature suit la mise en page libre."""

import unittest
from unittest.mock import patch

from backend import main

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
        unmarked = {k: v for k, v in LAYOUT.items() if k != "adapted"}
        for layout in (None, {}, unmarked, {"adapted": True, "pages": [{"blocks": []}]}):
            payload = _payload(full_cv={"layout": layout})
            self.assertIsNone(main._application_canvas_layout(payload), layout)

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
    def test_cv_edit_without_layout_keeps_the_saved_one(self):
        body = main.ApplicationUpdateBody(full_cv={"prenom": "B"})
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "get_adaptation", return_value=_payload()),
            patch.object(main, "update_adaptation", return_value=_payload()) as update,
            patch.object(main, "USE_SUPABASE", False),
        ):
            main.api_application_update(None, "adapt_1", body)
        kept = {k: v for k, v in LAYOUT.items() if k != "adapted"}
        self.assertEqual(update.call_args.args[1]["full_cv"], {"prenom": "B", "layout": kept})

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
