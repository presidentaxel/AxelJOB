"""AXE-1546 : le texte saisi ne part ni chez Resend ni dans les journaux."""

import logging
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from backend import main
from backend.main import CancelFeedbackBody, SupportTicketBody
from backend.services import support_ticket_store
from backend.services.support_ticket_store import (
    SupportTicketUnavailable,
    cancel_reason_code,
    save_support_ticket,
)

UID = "11111111-2222-3333-4444-555555555555"
SECRET = "mon texte tres personnel"


class _Request:
    def __init__(self) -> None:
        self.headers: dict[str, str] = {}
        self.state = SimpleNamespace()


def test_ticket_is_stored_and_email_has_no_user_text(monkeypatch: pytest.MonkeyPatch) -> None:
    saved: dict = {}

    def fake_save(user_id, **kwargs):
        saved.update(user_id=user_id, **kwargs)
        return 42

    monkeypatch.setattr(main, "SUPPORT_EMAIL", "support@example.test")
    monkeypatch.setattr(main, "RESEND_API_KEY", "re_test")
    monkeypatch.setattr(main, "_require_user_id", lambda _r: UID)
    monkeypatch.setattr(main, "_get_user_email_from_jwt", lambda _r: "user@example.test")
    monkeypatch.setattr(support_ticket_store, "save_support_ticket", fake_save)
    send = MagicMock()
    with patch("resend.Emails.send", send):
        out = main.api_support_ticket(
            _Request(), SupportTicketBody(subject="Sujet X", message=SECRET)
        )

    assert out == {"ok": True, "email": "user@example.test"}
    assert saved == {"user_id": UID, "subject": "Sujet X", "message": SECRET}
    params = send.call_args.args[0]
    sent = repr(params)
    assert SECRET not in sent
    assert "Sujet X" not in sent
    assert "user@example.test" not in sent
    assert "reply_to" not in params
    assert "42" in params["subject"]


def test_ticket_not_stored_means_no_email(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(*_a, **_k):
        raise SupportTicketUnavailable("unavailable")

    monkeypatch.setattr(main, "SUPPORT_EMAIL", "support@example.test")
    monkeypatch.setattr(main, "_require_user_id", lambda _r: UID)
    monkeypatch.setattr(main, "_get_user_email_from_jwt", lambda _r: "user@example.test")
    monkeypatch.setattr(support_ticket_store, "save_support_ticket", fail)
    send = MagicMock()
    with patch("resend.Emails.send", send), pytest.raises(HTTPException) as exc:
        main.api_support_ticket(_Request(), SupportTicketBody(subject="S", message="M"))
    assert exc.value.status_code == 503
    send.assert_not_called()


def test_cancel_feedback_comment_never_logged(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    saved: dict = {}
    monkeypatch.setattr(main, "_get_user_id", lambda _r: UID)
    monkeypatch.setattr(
        support_ticket_store, "save_support_ticket", lambda uid, **kw: saved.update(kw) or 1
    )
    with caplog.at_level(logging.DEBUG):
        out = main.api_cancel_feedback(_Request(), CancelFeedbackBody(reason="x", comment=SECRET))
    assert out == {"ok": True}
    assert SECRET not in caplog.text
    assert "reason=autre" in caplog.text
    assert saved == {"kind": "cancel_feedback", "reason": "autre", "message": SECRET}


def test_cancel_feedback_ok_when_store_is_down(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(*_a, **_k):
        raise SupportTicketUnavailable("unavailable")

    monkeypatch.setattr(main, "_get_user_id", lambda _r: None)
    monkeypatch.setattr(support_ticket_store, "save_support_ticket", fail)
    out = main.api_cancel_feedback(_Request(), CancelFeedbackBody(reason="trop_cher"))
    assert out == {"ok": True}


def test_cancel_reason_code_keeps_only_list_values() -> None:
    assert cancel_reason_code("trop_cher") == "trop_cher"
    assert cancel_reason_code("pas_utile") == "pas_utile"
    assert cancel_reason_code("texte libre") == "autre"
    assert cancel_reason_code("  ") is None
    assert cancel_reason_code(None) is None


def test_save_rejects_non_uuid_user() -> None:
    with pytest.raises(SupportTicketUnavailable):
        save_support_ticket("user_test", subject="S", message="M")


def test_admin_list_requires_support_admin(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "_require_user_id", lambda _r: UID)
    monkeypatch.setattr(main, "_get_user_email_from_jwt", lambda _r: "user@example.test")
    monkeypatch.setattr(main, "_is_support_admin", lambda *_a: False)
    with pytest.raises(HTTPException) as exc:
        main.api_admin_support_tickets(_Request())
    assert exc.value.status_code == 403


def test_admin_list_returns_tickets(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "_require_support_admin", lambda _r: None)
    rows = [{"id": 1, "kind": "ticket", "message": "M"}]
    monkeypatch.setattr(support_ticket_store, "list_support_tickets", lambda: rows)
    assert main.api_admin_support_tickets(_Request()) == {"tickets": rows}
