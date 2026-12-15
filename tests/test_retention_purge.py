"""AXE-1541 : purges selon les durées de conservation."""

from __future__ import annotations

from datetime import date

import pytest

from backend.services import retention_purge as rp


class _Cursor:
    def __init__(self, pool: _Pool) -> None:
        self._pool = pool
        self.rowcount = 0

    def __enter__(self) -> _Cursor:
        return self

    def __exit__(self, *_args: object) -> bool:
        return False

    def execute(self, sql: str, params: tuple) -> None:
        self._pool.calls.append((sql, params))
        self.rowcount = self._pool.rowcounts.pop(0)


class _Conn:
    def __init__(self, pool: _Pool) -> None:
        self._pool = pool

    def __enter__(self) -> _Conn:
        return self

    def __exit__(self, *_args: object) -> bool:
        return False

    def cursor(self) -> _Cursor:
        return _Cursor(self._pool)

    def commit(self) -> None:
        self._pool.commits += 1


class _Pool:
    def __init__(self, rowcounts: list[int]) -> None:
        self.rowcounts = rowcounts
        self.calls: list[tuple[str, tuple]] = []
        self.commits = 0

    def connection(self) -> _Conn:
        return _Conn(self)


def test_purge_table_deletes_by_date_in_batches_until_done() -> None:
    pool = _Pool([3, 3, 1])
    assert rp.purge_table(pool, "events", batch_size=3) == 7
    assert len(pool.calls) == 3
    assert pool.commits == 3
    sql, params = pool.calls[0]
    assert "DELETE FROM public.events" in sql
    assert "created_at < now() - interval '13 months'" in sql
    assert params == (3,)


def test_purge_table_gemini_usage_log_is_13_months() -> None:
    pool = _Pool([0])
    assert rp.purge_table(pool, "gemini_usage_log") == 0
    assert "public.gemini_usage_log" in pool.calls[0][0]
    assert "interval '13 months'" in pool.calls[0][0]


def test_purge_table_refuses_unknown_table() -> None:
    with pytest.raises(KeyError):
        rp.purge_table(_Pool([0]), "user_plans")


def test_purge_jsonl_files_keeps_six_months(tmp_path) -> None:
    for name in (
        "cv_bot_2026-01-01.jsonl",  # plus de 6 mois
        "cv_bot_2026-06-14.jsonl",  # 183 jours pile : gardé
        "cv_bot_2026-12-01.jsonl",
        "cv_bot_pas-une-date.jsonl",
        "autre_2020-01-01.jsonl",
    ):
        (tmp_path / name).write_text("{}\n", encoding="utf-8")
    assert rp.purge_jsonl_files(tmp_path, today=date(2026, 12, 14)) == 1
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "autre_2020-01-01.jsonl",
        "cv_bot_2026-06-14.jsonl",
        "cv_bot_2026-12-01.jsonl",
        "cv_bot_pas-une-date.jsonl",
    ]


def test_purge_jsonl_files_missing_dir(tmp_path) -> None:
    assert rp.purge_jsonl_files(tmp_path / "absent") == 0


def test_run_if_due_runs_once_per_day(monkeypatch) -> None:
    runs: list[int] = []
    monkeypatch.setattr(rp, "_last_run", None)
    monkeypatch.setattr(rp, "run_retention_purges", lambda: runs.append(1) or {})
    assert rp.run_retention_purges_if_due(now=1000.0)
    assert not rp.run_retention_purges_if_due(now=1000.0 + 3600)
    assert rp.run_retention_purges_if_due(now=1000.0 + 24 * 3600)
    assert len(runs) == 2


def test_run_retention_purges_without_pool_only_cleans_files(monkeypatch, tmp_path) -> None:
    from backend import event_log, supabase_pg

    (tmp_path / "cv_bot_2020-01-01.jsonl").write_text("{}\n", encoding="utf-8")
    monkeypatch.setattr(event_log, "LOGS_DIR", tmp_path)
    monkeypatch.setattr(supabase_pg, "get_pool", lambda: None)
    assert rp.run_retention_purges() == {"jsonl_files": 1}


def test_run_retention_purges_one_table_failure_does_not_stop_the_other(
    monkeypatch, tmp_path
) -> None:
    from backend import event_log, supabase_pg

    monkeypatch.setattr(event_log, "LOGS_DIR", tmp_path)
    monkeypatch.setattr(supabase_pg, "get_pool", lambda: object())

    def fake_purge(_pool, table):
        if table == "events":
            raise RuntimeError("boom")
        return 4

    monkeypatch.setattr(rp, "purge_table", fake_purge)
    assert rp.run_retention_purges() == {"jsonl_files": 0, "gemini_usage_log": 4}


def test_each_retained_table_has_its_query_with_the_same_duration() -> None:
    assert set(rp._PURGE_SQL) == set(rp.TABLE_RETENTION_MONTHS)
    for table, months in rp.TABLE_RETENTION_MONTHS.items():
        assert f"interval '{months} months'" in rp._PURGE_SQL[table]
        assert rp._PURGE_SQL[table].count(f"public.{table}") == 2
