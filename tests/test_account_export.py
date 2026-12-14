"""L'export RGPD (AXE-1548) ne lit que le compte du JWT, toutes ses tables et ses fichiers."""

from __future__ import annotations

import io
import json
import zipfile
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from backend import event_log, main
from backend.services import account_export
from backend.services.account_export import OWNED_TABLES, build_account_export_zip

_UID = "11111111-1111-1111-1111-111111111111"
_OTHER = "22222222-2222-2222-2222-222222222222"


class _Query:
    def __init__(self, sb, table):
        self.sb, self.table, self.filters, self.window = sb, table, [], None

    def select(self, _cols):
        return self

    def eq(self, column, value):
        self.filters.append((column, value))
        return self

    def range(self, start, end):
        self.window = (start, end)
        return self

    def execute(self):
        self.sb.queries.append((self.table, tuple(self.filters)))
        if self.table in self.sb.broken:
            raise RuntimeError("missing table")
        rows = self.sb.rows.get(self.table, [])
        start, end = self.window
        return SimpleNamespace(data=rows[start : end + 1])


class _Bucket:
    def __init__(self, sb, name):
        self.sb, self.name = sb, name

    def list(self, prefix, _opts=None):
        self.sb.listed.append((self.name, prefix))
        return self.sb.tree.get((self.name, prefix), [])

    def download(self, path):
        return f"{self.name}:{path}".encode()


class _FakeSupabase:
    def __init__(self, rows=None, broken=()):
        self.rows, self.broken = rows or {}, set(broken)
        self.queries, self.listed = [], []
        self.tree = {
            ("cv_photos", _UID): [
                {"name": "photo.jpg", "id": "f1"},
                {"name": "canvas", "id": None},
            ],
            ("cv_photos", f"{_UID}/canvas"): [{"name": "img.png", "id": "f2"}],
            ("application_docs", _UID): [{"name": "app1", "id": None}],
            ("application_docs", f"{_UID}/app1"): [{"name": "lettre.pdf", "id": "f3"}],
        }
        user = SimpleNamespace(model_dump=lambda mode=None: {"id": _UID, "email": "a@b.fr", "x": 1})
        self.auth = SimpleNamespace(
            admin=SimpleNamespace(get_user_by_id=lambda uid: SimpleNamespace(user=user))
        )
        self.storage = SimpleNamespace(from_=lambda name: _Bucket(self, name))

    def table(self, name):
        return _Query(self, name)


def _export(sb):
    with patch("backend.db._get_supabase", return_value=sb):
        return zipfile.ZipFile(io.BytesIO(build_account_export_zip(_UID)))


def test_every_table_is_read_with_the_jwt_id_only() -> None:
    sb = _FakeSupabase(rows={"applications": [{"id": "app1", "user_id": _UID}]})
    zf = _export(sb)
    anon = event_log.get_anon_user_id(_UID)
    expected = {(t, ((c, anon if k == "anon" else _UID),)) for t, c, k in OWNED_TABLES}
    assert set(sb.queries) == expected
    assert all(_OTHER not in str(q) for q in sb.queries)
    for table, _c, _k in OWNED_TABLES:
        assert f"donnees/{table}.json" in zf.namelist()
    assert json.loads(zf.read("donnees/applications.json")) == [{"id": "app1", "user_id": _UID}]


def test_zip_has_account_and_user_files_only() -> None:
    sb = _FakeSupabase()
    zf = _export(sb)
    names = zf.namelist()
    assert json.loads(zf.read("compte.json"))["email"] == "a@b.fr"
    assert "x" not in json.loads(zf.read("compte.json"))
    assert f"fichiers/cv_photos/{_UID}/photo.jpg" in names
    assert f"fichiers/cv_photos/{_UID}/canvas/img.png" in names
    assert f"fichiers/application_docs/{_UID}/app1/lettre.pdf" in names
    assert all(prefix.startswith(_UID) for _bucket, prefix in sb.listed)
    assert "LISEZMOI.txt" in names


def test_rows_are_paginated() -> None:
    sb = _FakeSupabase(rows={"events": [{"n": i} for i in range(2500)]})
    zf = _export(sb)
    assert len(json.loads(zf.read("donnees/events.json"))) == 2500


def test_unreadable_table_is_named_in_readme() -> None:
    zf = _export(_FakeSupabase(broken={"promo_redemptions"}))
    assert "donnees/promo_redemptions.json" not in zf.namelist()
    assert "promo_redemptions" in zf.read("LISEZMOI.txt").decode()


@pytest.mark.parametrize("uid", ["", "default", "../x", "abc"])
def test_invalid_user_is_refused(uid) -> None:
    with pytest.raises(HTTPException) as exc:
        build_account_export_zip(uid)
    assert exc.value.status_code == 400


def test_route_returns_zip_and_is_rate_limited() -> None:
    req = SimpleNamespace(headers={}, state=SimpleNamespace())
    with (
        patch.object(main, "_require_user_id", return_value=_UID),
        patch.object(account_export, "build_account_export_zip", return_value=b"PK"),
        patch.object(main, "check_rate_limit") as limit,
    ):
        resp = main.api_account_export(req)
    assert resp.body == b"PK"
    assert resp.media_type == "application/zip"
    assert "attachment" in resp.headers["content-disposition"]
    limit.assert_called_once_with(_UID, 2, scope="account_export")
