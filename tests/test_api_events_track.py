"""POST /api/events/track — whitelist frontend (AXE-394).

Appelle le handler directement (pas de TestClient), comme
``tests/test_api_ats_route.py``.
"""

from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException

from backend import event_log, main


class _FakeRequest:
    def __init__(self) -> None:
        self.headers = {}
        self.state = SimpleNamespace()


ORPHANS = (
    (
        event_log.EVENT_BASE_CV_PDF_DOWNLOADED,
        {"template_id": "minimal", "source": "cv_tab"},
    ),
    (
        event_log.EVENT_FIRST_OFFER_NUDGE_CTA,
        {"action": "go_cv"},
    ),
    (
        event_log.EVENT_NEW_CANDIDATURE_WORKSPACE,
        {"had_adapted_cv": True},
    ),
)


class TestAllowedFrontendEvents(unittest.TestCase):
    def test_orphan_names_are_whitelisted(self):
        for name, _ctx in ORPHANS:
            self.assertIn(name, main._ALLOWED_FRONTEND_EVENTS)

    def test_login_is_whitelisted(self):
        self.assertIn(event_log.EVENT_LOGIN, main._ALLOWED_FRONTEND_EVENTS)
        self.assertEqual(event_log.EVENT_LOGIN, "login")

    def test_frozen_strings(self):
        self.assertEqual(event_log.EVENT_BASE_CV_PDF_DOWNLOADED, "base_cv_pdf_downloaded")
        self.assertEqual(event_log.EVENT_FIRST_OFFER_NUDGE_CTA, "first_offer_nudge_cta")
        self.assertEqual(event_log.EVENT_NEW_CANDIDATURE_WORKSPACE, "new_candidature_workspace")


class TestRouteRejectsUnknown(unittest.TestCase):
    def test_unknown_event_returns_400(self):
        body = main.TrackEventBody(event_type="not_a_real_event", context={})
        with self.assertRaises(HTTPException) as ctx:
            main.api_events_track(_FakeRequest(), body)
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(ctx.exception.detail, "Event type non autorisé")


class TestRouteAcceptsOrphans(unittest.TestCase):
    def test_each_orphan_logs_and_returns_ok(self):
        for event_type, context in ORPHANS:
            body = main.TrackEventBody(event_type=event_type, context=context)
            with (
                patch.object(main, "_get_user_id", return_value="user_test"),
                patch.object(main.event_log, "log_event") as mock_log,
            ):
                out = main.api_events_track(_FakeRequest(), body)
            self.assertEqual(out, {"ok": True})
            mock_log.assert_called_once()
            args, kwargs = mock_log.call_args
            self.assertEqual(args[0], event_type)
            self.assertEqual(args[1], "user_test")
            self.assertEqual(args[2], context)


class TestRouteAcceptsLogin(unittest.TestCase):
    def test_login_logs_and_returns_ok(self):
        body = main.TrackEventBody(event_type=event_log.EVENT_LOGIN, context={"method": "google"})
        with (
            patch.object(main, "_get_user_id", return_value="user_test"),
            patch.object(main.event_log, "log_event") as mock_log,
        ):
            out = main.api_events_track(_FakeRequest(), body)
        self.assertEqual(out, {"ok": True})
        mock_log.assert_called_once()
        self.assertEqual(mock_log.call_args.args[0], "login")
        self.assertEqual(mock_log.call_args.args[2], {"method": "google"})


class TestAudienceEventsNotLinked(unittest.TestCase):
    """AXE-1539 : mesure d'audience exemptée, sans lien avec le compte."""

    VISITOR = "11111111-2222-3333-4444-555555555555"
    APP_SESSION = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"

    def _track(self, context):
        body = main.TrackEventBody(
            event_type=event_log.EVENT_PAGE_VIEW, context=context, session_id=self.VISITOR
        )
        req = _FakeRequest()
        req.headers = {"X-Analytics-Session-Id": self.APP_SESSION}
        with (
            patch("backend.services.analytics_opt_out._pool", return_value=None),
            patch.object(main, "_get_user_id", return_value="user_test"),
            patch.object(main.event_log, "log_event") as mock_log,
        ):
            self.assertEqual(main.api_events_track(req, body), {"ok": True})
        return mock_log.call_args_list

    def test_page_view_without_account_nor_app_session(self):
        calls = self._track({"view": "cv"})
        self.assertEqual(len(calls), 1)
        args, kwargs = calls[0]
        self.assertEqual(args[:3], (event_log.EVENT_PAGE_VIEW, None, {"view": "cv"}))
        self.assertEqual(kwargs["session_id"], self.VISITOR)

    def test_opted_out_account_sends_nothing(self):
        with patch("backend.services.analytics_opt_out.is_opted_out", return_value=True):
            calls = self._track({"view": "cv", "attribution": {"source": "x"}})
        self.assertEqual(calls, [])

    def test_attribution_split_to_account_without_ad_ids(self):
        attribution = {"source": "linkedin", "ref_host": "lnkd.in", "gclid": "g", "fbclid": "f"}
        calls = self._track({"view": "cv", "attribution": attribution})
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0].args[1], None)
        self.assertNotIn("attribution", calls[0].args[2])
        self.assertEqual(calls[1].args[0], event_log.EVENT_FIRST_TOUCH_ATTRIBUTION)
        self.assertEqual(calls[1].args[1], "user_test")
        self.assertEqual(
            calls[1].args[2], {"attribution": {"source": "linkedin", "ref_host": "lnkd.in"}}
        )


if __name__ == "__main__":
    unittest.main()
