"""La suppression de compte ne vise que l'utilisateur demandé."""

import pytest
from fastapi import HTTPException

from backend.services.account_delete import (
    OWNED_ROW_DELETES,
    assert_subscription_cancel_confirmed,
    owned_delete_params,
    subscription_is_active,
)

_UID = "11111111-1111-1111-1111-111111111111"
_OTHER = "22222222-2222-2222-2222-222222222222"


def test_statements_are_scoped_to_the_jwt_user() -> None:
    statements = owned_delete_params(_UID)
    assert len(statements) == len(OWNED_ROW_DELETES)
    for sql, params in statements:
        assert "WHERE" in sql
        assert params == (_UID,)
        assert _OTHER not in sql
        assert "default" not in sql
    assert any("user_sign_ins" in sql and "::uuid" in sql for sql, _params in statements)


def test_default_profile_is_refused() -> None:
    with pytest.raises(HTTPException) as exc:
        owned_delete_params("default")
    assert exc.value.status_code == 400


def test_active_subscription_requires_explicit_cancel() -> None:
    assert subscription_is_active("active")
    assert subscription_is_active("trialing")
    assert not subscription_is_active("canceled")
    assert not subscription_is_active(None)
    with pytest.raises(HTTPException) as exc:
        assert_subscription_cancel_confirmed("active", False)
    assert exc.value.status_code == 400
    assert_subscription_cancel_confirmed("active", True)
    assert_subscription_cancel_confirmed("canceled", False)


def test_empty_user_is_refused() -> None:
    with pytest.raises(HTTPException) as exc:
        owned_delete_params("")
    assert exc.value.status_code == 400


# --- Suppression complète : lignes, fichiers, Stripe, Auth (AXE-1540) ---

from contextlib import contextmanager  # noqa: E402
from unittest.mock import MagicMock, patch  # noqa: E402

from backend.services import account_delete  # noqa: E402


class _FakePool:
    """Pool psycopg en mémoire : garde chaque requête exécutée."""

    def __init__(self, raise_on: dict[str, Exception] | None = None) -> None:
        self.executed: list[tuple[str, tuple]] = []
        self.raise_on = raise_on or {}

    @contextmanager
    def connection(self):
        conn = MagicMock()

        @contextmanager
        def _tx():
            yield

        @contextmanager
        def _cursor():
            cur = MagicMock()

            def _execute(sql, params):
                for table, exc in self.raise_on.items():
                    if f"public.{table} " in sql:
                        raise exc
                self.executed.append((sql, params))

            cur.execute.side_effect = _execute
            yield cur

        conn.transaction.side_effect = _tx
        conn.cursor.side_effect = _cursor
        yield conn


class _FakeBucket:
    """Bucket Storage : dossiers sans id, fichiers avec id."""

    def __init__(self, tree: dict[str, list[dict]]) -> None:
        self.tree = tree
        self.removed: list[str] = []

    def list(self, path, _options=None):
        return self.tree.get(path, [])

    def remove(self, paths):
        self.removed.extend(paths)


def _fake_sb(buckets: dict[str, _FakeBucket]):
    sb = MagicMock()
    sb.storage.from_.side_effect = lambda name: buckets[name]
    return sb


def _run(pool, sb, customer_id="cus_1", stripe=None):
    stripe = stripe or MagicMock()
    with (
        patch("backend.db._get_supabase", return_value=sb),
        patch("backend.supabase_pg.get_pool", return_value=pool),
        patch("backend.config.STRIPE_SECRET_KEY", "sk_test"),
        patch("backend.services.billing_notifications.stripe_client", return_value=stripe),
    ):
        account_delete.delete_my_account(_UID, stripe_customer_id=customer_id)
    return stripe


def _buckets():
    return {
        "cv_photos": _FakeBucket(
            {
                _UID: [{"name": "photo.jpg", "id": "f1"}, {"name": "canvas", "id": None}],
                f"{_UID}/canvas": [{"name": "a.png", "id": "f2"}],
            }
        ),
        "application_docs": _FakeBucket(
            {
                _UID: [{"name": "app1", "id": None}],
                f"{_UID}/app1": [{"name": "cv.pdf", "id": "f3"}],
            }
        ),
    }


def test_every_user_table_is_covered() -> None:
    tables = {t for t, _c, _s in OWNED_ROW_DELETES}
    assert tables == {
        "cv_base",
        "applications",
        "user_plans",
        "gemini_usage",
        "cv_templates",
        "user_sign_ins",
        "events",
        "gemini_usage_log",
        "user_referrals",
        "promo_redemptions",
        "inactivity_reminder_sends",
        "analytics_opt_outs",
    }


def test_delete_removes_rows_files_stripe_then_auth() -> None:
    pool = _FakePool()
    buckets = _buckets()
    sb = _fake_sb(buckets)
    stripe = _run(pool, sb)
    # Chaque requête porte l'id du JWT, aucune autre valeur.
    assert len(pool.executed) == len(OWNED_ROW_DELETES) + 1
    for sql, params in pool.executed:
        assert "WHERE" in sql
        assert set(params) == {_UID}
    assert any("allowed_user_ids" in sql for sql, _p in pool.executed)
    assert sorted(buckets["cv_photos"].removed) == [f"{_UID}/canvas/a.png", f"{_UID}/photo.jpg"]
    assert buckets["application_docs"].removed == [f"{_UID}/app1/cv.pdf"]
    stripe.customers.delete.assert_called_once_with("cus_1")
    sb.auth.admin.delete_user.assert_called_once_with(_UID)


def test_stripe_failure_does_not_block_deletion() -> None:
    stripe = MagicMock()
    stripe.customers.delete.side_effect = RuntimeError("stripe down")
    sb = _fake_sb(_buckets())
    _run(_FakePool(), sb, stripe=stripe)
    sb.auth.admin.delete_user.assert_called_once_with(_UID)


def test_no_customer_skips_stripe() -> None:
    stripe = _run(_FakePool(), _fake_sb(_buckets()), customer_id=None)
    stripe.customers.delete.assert_not_called()


def test_row_failure_keeps_auth_user_for_retry() -> None:
    sb = _fake_sb(_buckets())
    with pytest.raises(HTTPException) as exc:
        _run(_FakePool({"events": RuntimeError("boom")}), sb)
    assert exc.value.status_code == 503
    sb.auth.admin.delete_user.assert_not_called()


def test_storage_failure_keeps_auth_user_for_retry() -> None:
    buckets = _buckets()
    buckets["application_docs"].remove = MagicMock(side_effect=RuntimeError("storage down"))
    sb = _fake_sb(buckets)
    stripe = MagicMock()
    with pytest.raises(HTTPException):
        _run(_FakePool(), sb, stripe=stripe)
    stripe.customers.delete.assert_not_called()
    sb.auth.admin.delete_user.assert_not_called()


def test_missing_table_is_not_a_failure() -> None:
    class _Undefined(Exception):
        sqlstate = "42P01"

    pool = _FakePool({"inactivity_reminder_sends": _Undefined()})
    sb = _fake_sb(_buckets())
    _run(pool, sb)
    sb.auth.admin.delete_user.assert_called_once_with(_UID)
