"""Version des CGU : inscription (AXE-1543) et nouvel accord quand elles changent (AXE-1636).

Base factice, pas de prod.
"""

import re
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from backend import main
from backend.services import cgu

ROOT = Path(__file__).resolve().parents[1]
MONTHS = {
    m: i
    for i, m in enumerate(
        "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(),
        start=1,
    )
}


def _published_cgu_version() -> str:
    html = (ROOT / "frontend/public/cgu.html").read_text(encoding="utf-8")
    day, month, year = re.search(r"Dernière mise à jour : (\d{1,2}) (\w+) (\d{4})", html).groups()
    return f"{year}-{MONTHS[month]:02d}-{int(day):02d}"


def _recorded_cgu_version() -> str:
    # La migration la plus récente qui redéfinit la fonction fait foi.
    versions = []
    for path in sorted((ROOT / "backend").glob("supabase_migration_*.sql")):
        sql = path.read_text(encoding="utf-8")
        if "function public.record_cgu_acceptance" in sql:
            versions += re.findall(r"values \(new\.id, '(\d{4}-\d{2}-\d{2})'", sql)
    assert versions, "aucune migration ne définit record_cgu_acceptance"
    return max(versions)


def test_recorded_version_matches_published_cgu() -> None:
    assert _recorded_cgu_version() == _published_cgu_version()


def test_current_version_is_the_published_one() -> None:
    # Monter CGU_VERSION impose de publier le nouveau texte et la migration du déclencheur.
    assert cgu.CGU_VERSION == _published_cgu_version() == _recorded_cgu_version()


UID = "11111111-2222-3333-4444-555555555555"


class _FakePool:
    """Table cgu_acceptances en mémoire : {(user_id, version): accepted_at}."""

    def __init__(self, rows: dict | None = None):
        self.rows = rows if rows is not None else {}

    @contextmanager
    def connection(self):
        pool = self

        class _Cur:
            def execute(self, sql, params):
                uid, version = params
                if sql.startswith("INSERT"):
                    pool.rows.setdefault((uid, version), "now()")
                    self._hit = None
                else:
                    self._hit = any(u == uid and v >= version for u, v in pool.rows)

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


def _status(pool: _FakePool) -> dict:
    req = SimpleNamespace(headers={}, state=SimpleNamespace())
    with (
        patch.object(cgu, "_pool", return_value=pool),
        patch.object(main, "_require_user_id", return_value=UID),
    ):
        return main.api_get_cgu_status(req)


def _accept(pool: _FakePool, version: str) -> dict:
    req = SimpleNamespace(headers={}, state=SimpleNamespace())
    with (
        patch.object(cgu, "_pool", return_value=pool),
        patch.object(main, "_require_user_id", return_value=UID),
    ):
        return main.api_accept_cgu(req, main.CguAcceptBody(version=version))


def test_up_to_date_account_is_not_blocked() -> None:
    status = _status(_FakePool({(UID, cgu.CGU_VERSION): "2026-03-21"}))
    assert status == {"version": cgu.CGU_VERSION, "accepted": True, "changes": cgu.CGU_CHANGES}


def test_account_on_older_version_sees_the_screen() -> None:
    assert _status(_FakePool({(UID, "2025-01-01"): "2025-01-01"}))["accepted"] is False


def test_account_without_any_row_is_late() -> None:
    # Inscrit avant l'enregistrement de l'accord (AXE-1543) : aucune ligne.
    other = "22222222-2222-3333-4444-555555555555"
    assert _status(_FakePool({(other, cgu.CGU_VERSION): "x"}))["accepted"] is False


def test_bumping_the_version_asks_everyone_again() -> None:
    pool = _FakePool({(UID, cgu.CGU_VERSION): "x"})
    with (
        patch.object(cgu, "CGU_VERSION", "2099-01-01"),
        patch.object(cgu, "_pool", return_value=pool),
    ):
        assert cgu.has_accepted_current(UID) is False


def test_acceptance_is_recorded_with_version_and_date() -> None:
    pool = _FakePool()
    assert _accept(pool, cgu.CGU_VERSION) == {"version": cgu.CGU_VERSION, "accepted": True}
    assert (UID, cgu.CGU_VERSION) in pool.rows  # accepted_at : now() côté base
    assert _status(pool)["accepted"] is True


def test_accepting_a_stale_version_is_refused() -> None:
    pool = _FakePool()
    with pytest.raises(HTTPException) as exc:
        _accept(pool, "2000-01-01")
    assert exc.value.status_code == 409
    assert pool.rows == {}


def test_database_down_does_not_lock_the_app_but_acceptance_fails_loudly() -> None:
    with patch.object(cgu, "_pool", return_value=None):
        assert cgu.has_accepted_current(UID) is True
    req = SimpleNamespace(headers={}, state=SimpleNamespace())
    with (
        patch.object(cgu, "_pool", return_value=None),
        patch.object(main, "_require_user_id", return_value=UID),
        pytest.raises(HTTPException) as exc,
    ):
        main.api_accept_cgu(req, main.CguAcceptBody(version=cgu.CGU_VERSION))
    assert exc.value.status_code == 503
