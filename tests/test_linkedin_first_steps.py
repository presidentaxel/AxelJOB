"""AXE-1420 : un nouvel inscrit, au CV vide, retrouve son nom et sa photo LinkedIn."""

import unittest
from unittest.mock import patch

from backend import main

PROFILE = {"prenom": "Ada", "nom": "Byron", "photo_url": "https://exemple/photo.jpg"}


class TestLinkedInOnEmptyCv(unittest.TestCase):
    def test_proposals_are_applied_to_an_empty_cv(self):
        proposed = main._build_linkedin_proposed_changes({}, PROFILE)
        self.assertEqual([c["field"] for c in proposed], ["prenom", "nom", "photo_url"])
        body = main.ApplyLinkedInBody(
            changes=[{"field": c["field"], "linkedin_value": c["linkedin_value"]} for c in proposed]
        )
        with (
            patch.object(main, "_require_user_id", return_value="u1"),
            patch.object(main, "check_rate_limit"),
            patch.object(main, "ensure_budget"),
            patch.object(main, "load_cv_base", return_value={}),
            patch.object(main, "save_cv_base") as save,
            patch.object(main, "USE_SUPABASE", False),
        ):
            main.api_cv_apply_linkedin(None, body)
        self.assertEqual(save.call_args.args[0], PROFILE)
