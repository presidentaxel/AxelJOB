"""Opposition au suivi enregistrée sur le compte (AXE-1539). Base factice, pas de prod."""

from __future__ import annotations

from contextlib import contextmanager
from unittest.mock import patch

import pytest

from backend import event_log
from backend.services import analytics_opt_out as opt

UID = "11111111-2222-3333-4444-555555555555"


class _FakePool:
    def __init__(self, rows: set[str], fail: Exception | None = None):
        self.rows = rows
        self.fail = fail
        self.queries = 0

    @contextmanager
    def connection(self):
        pool = self

        class _Cur:
            def execute(self, sql, params):
                pool.queries += 1
                if pool.fail:
                    raise pool.fail
                if sql.startswith("INSERT"):
                    pool.rows.add(params[0])
                elif sql.startswith("DELETE"):
                    pool.rows.discard(params[0])
                self._hit = params[0] in pool.rows

            def fetchone(self):
                return (1,) if self._hit else None

        class _Conn:
            def cursor(self):
                @contextmanager
                def _c():
                    yield _Cur()

                return _c()

            def commit(self):
                pass

        yield _Conn()


@pytest.fixture(autouse=True)
def _clear_cache():
    opt._CACHE.clear()
    yield
    opt._CACHE.clear()


def test_set_then_read_and_cache():
    pool = _FakePool(set())
    with patch.object(opt, "_pool", return_value=pool):
        assert opt.is_opted_out(UID) is False
        opt.set_opted_out(UID, True)
        assert opt.is_opted_out(UID) is True
        opt.set_opted_out(UID, False)
        assert opt.is_opted_out(UID) is False
    assert pool.queries == 3  # 1 lecture + 2 écritures, le reste vient du cache


def test_not_an_account_is_never_opted_out():
    assert opt.is_opted_out(None) is False
    assert opt.is_opted_out("default") is False


def test_read_error_counts_as_opted_out_but_missing_table_does_not():
    with patch.object(opt, "_pool", return_value=_FakePool(set(), RuntimeError("boom"))):
        assert opt.is_opted_out(UID) is True
    missing = RuntimeError('relation "public.analytics_opt_outs" does not exist')
    with patch.object(opt, "_pool", return_value=_FakePool(set(), missing)):
        assert opt.is_opted_out(UID) is False


def test_write_without_pool_is_unavailable():
    with patch.object(opt, "_pool", return_value=None), pytest.raises(opt.OptOutUnavailable):
        opt.set_opted_out(UID, True)


def test_worker_drops_events_of_opted_out_accounts():
    items = [
        ({"user_id": "x"}, "adaptation_completed", UID, {}),
        ({"user_id": "y"}, "adaptation_completed", "22222222-2222-3333-4444-555555555555", {}),
        ({"user_id": "anonymous"}, "page_view", None, {}),
    ]
    with patch.object(opt, "_pool", return_value=_FakePool({UID})):
        kept = event_log._without_opted_out(items)
    assert [it[2] for it in kept] == ["22222222-2222-3333-4444-555555555555", None]
