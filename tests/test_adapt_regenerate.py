"""AXE-1303 : relancer une adaptation (plafonnée, hors quota) et garder les versions du CV."""

from unittest.mock import patch

import pytest
from fastapi import HTTPException

from backend import main


class _Req:
    headers: dict = {}


def _body(**kw):
    return main.AdaptRunBody(description="Développeur React à Lyon", **kw)


def test_versions_keep_current_cv_and_cap():
    prev = {"full_cv": {"v": 6}, "cv_versions": [{"cv": {"v": i}} for i in range(5)]}
    versions = main._cv_versions_with_current(prev)
    assert len(versions) == main.MAX_CV_VERSIONS
    assert versions[-1]["cv"] == {"v": 6}
    assert versions[0]["cv"] == {"v": 1}
    assert main._cv_versions_with_current({}) == []


def test_keep_saved_offer_link_counts_regenerations():
    prev = {"full_cv": {"v": 1}, "regenerations": 1, "source_offre": "LinkedIn"}
    with patch.object(main, "get_adaptation", return_value=prev):
        payload: dict = {}
        main._keep_saved_offer_link("a1", payload, "u1", regenerate=True)
    assert payload["regenerations"] == 2
    assert payload["cv_versions"][-1]["cv"] == {"v": 1}
    assert payload["source_offre"] == "LinkedIn"


@pytest.mark.parametrize(
    ("existing", "plan", "status"),
    [
        ({}, "free", 400),
        ({"full_cv": {"v": 1}, "regenerations": main.MAX_REGENERATIONS_PER_OFFER}, "free", 402),
    ],
)
def test_regenerate_refused_without_cv_or_over_free_cap(existing, plan, status):
    with (
        patch.object(main, "_get_user_id", return_value="u1"),
        patch.object(main, "check_rate_limit"),
        patch.object(main, "get_adaptation", return_value=existing),
        patch.object(main, "get_user_plan", return_value=plan),
        patch.object(main, "get_paywall_disabled", return_value=False),
        patch.object(main, "_enforce_free_limits") as limits,
    ):
        with pytest.raises(HTTPException) as err:
            main._adapt_run_prepare(_Req(), _body(regenerate=True))
    assert err.value.status_code == status
    if status == 402:
        assert "Pro" in err.value.detail
    limits.assert_not_called()


def test_regenerate_unlimited_on_pro():
    existing = {"full_cv": {"v": 1}, "regenerations": 50}
    with (
        patch.object(main, "_get_user_id", return_value="u1"),
        patch.object(main, "check_rate_limit"),
        patch.object(main, "get_adaptation", return_value=existing),
        patch.object(main, "get_user_plan", return_value="pro"),
        patch.object(main, "get_paywall_disabled", return_value=False),
        patch.object(main, "_enforce_free_limits", side_effect=RuntimeError("passé la limite")),
    ):
        with pytest.raises(RuntimeError):
            main._adapt_run_prepare(_Req(), _body(regenerate=True))


def test_regenerate_skips_adaptation_quota():
    with (
        patch.object(main, "_get_user_id", return_value="u1"),
        patch.object(main, "check_rate_limit"),
        patch.object(main, "get_adaptation", return_value={"full_cv": {"v": 1}}),
        patch.object(main, "_enforce_free_limits", side_effect=RuntimeError("stop")) as limits,
    ):
        with pytest.raises(RuntimeError):
            main._adapt_run_prepare(_Req(), _body(regenerate=True))
    assert limits.call_args.kwargs == {"check_quota": False}


def test_patch_keep_previous_version_is_not_stored_as_field():
    body = main.ApplicationUpdateBody(full_cv={"v": 2}, keep_previous_version=True)
    current = {"full_cv": {"v": 1}, "statut": "candidature_envoyee"}
    with (
        patch.object(main, "_require_user_id", return_value="u1"),
        patch.object(main, "get_adaptation", return_value=current),
        patch.object(main, "update_adaptation", return_value={"full_cv": {"v": 2}}) as upd,
        patch.object(main, "USE_SUPABASE", False),
    ):
        main.api_application_update(_Req(), "a1", body)
    updates = upd.call_args.args[1]
    assert "keep_previous_version" not in updates
    assert updates["cv_versions"][-1]["cv"] == {"v": 1}


def test_stream_stopped_before_finalize_saves_nothing():
    """AXE-1655 : « Arrêter » pendant la dernière étape ne sauvegarde pas, donc ne compte pas."""
    import asyncio

    class _Gone:
        async def is_disconnected(self):
            return True

    prep = {
        "selected_steps": [],
        "offre": {"titre": "Développeur React", "description": "Développeur React à Lyon"},
        "cv_base": {"resume": "x"},
        "rapport": {},
        "user_id": "u1",
    }

    async def _lines():
        resp = await main.api_adapt_run_stream(_Gone(), _body())
        return [line async for line in resp.body_iterator]

    with (
        patch.object(main, "_adapt_run_prepare", return_value=prep),
        patch.object(main, "_adapt_run_finalize_result") as finalize,
    ):
        lines = asyncio.run(_lines())
    finalize.assert_not_called()
    assert not any('"result"' in line for line in lines)
