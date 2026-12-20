"""AXE-1723 : pas d'adaptation avec un profil sans expérience ni formation."""

from unittest.mock import patch

import pytest
from fastapi import HTTPException

from backend import main


class _Req:
    headers: dict = {}


@pytest.mark.parametrize(
    "cv",
    [{}, {"prenom": "Léa", "experiences": [{"poste": " "}], "formations": [{"diplome": ""}]}],
)
def test_empty_profile_refused(cv):
    with pytest.raises(HTTPException) as err:
        main._require_profile_for_adapt(cv)
    assert err.value.status_code == 400


@pytest.mark.parametrize(
    "cv", [{"experiences": [{"poste": "Vendeuse"}]}, {"formations": [{"diplome": "BTS"}]}]
)
def test_one_experience_or_formation_is_enough(cv):
    main._require_profile_for_adapt(cv)


def test_adapt_plan_refused_before_ai_and_save():
    with (
        patch.object(main, "_get_user_id", return_value="u1"),
        patch.object(main, "check_rate_limit"),
        patch.object(main, "load_cv_base", return_value={}),
        patch.object(main, "_save_adapt_plan") as save,
        patch("backend.services.adapter.plan_adaptation_todo") as plan,
    ):
        with pytest.raises(HTTPException) as err:
            main.api_adapt_plan(_Req(), main.AdaptPlanBody(description="Vendeur·se à Lyon"))
    assert err.value.status_code == 400
    plan.assert_not_called()
    save.assert_not_called()
