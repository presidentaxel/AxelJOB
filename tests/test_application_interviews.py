"""AXE-1317 : plusieurs entretiens par candidature, stockés dans la colonne `interviews`."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

from backend import db, main


class TestInterviewsStorage(unittest.TestCase):
    def test_payload_with_interviews_merges_column(self):
        row = {"payload": {"statut": "interview"}, "interviews": [{"etape": "RH"}]}
        self.assertEqual(
            db._payload_with_interviews(row),
            {"statut": "interview", "interviews": [{"etape": "RH"}]},
        )
        self.assertEqual(db._payload_with_interviews({"payload": {}})["interviews"], [])

    def test_application_row_exposes_interviews_not_legacy_fields(self):
        row = db._application_row("a1", {"interviews": [{"etape": "Final"}]})
        self.assertEqual(row["interviews"], [{"etape": "Final"}])
        self.assertNotIn("interview_type", row)

    def test_save_without_interviews_keeps_existing_ones(self):
        """Une sauvegarde du payload seul (ex. réadaptation) n'efface pas les entretiens."""
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(db, "ADAPTATIONS_DIR", Path(tmp)),
            patch.object(db, "_get_supabase", return_value=None),
        ):
            db.save_adaptation("adapt_1", {"interviews": [{"etape": "RH"}]}, user_id="u1")
            db.save_adaptation("adapt_1", {"poste": "Dev"}, user_id="u1")
            saved = json.loads(Path(tmp, "adapt_1.json").read_text(encoding="utf-8"))
            self.assertEqual(saved["interviews"], [{"etape": "RH"}])
            updated = db.update_adaptation("adapt_1", {"interviews": []}, user_id="u1")
            self.assertEqual(updated["interviews"], [])


class TestInterviewApi(unittest.TestCase):
    def test_etape_is_required_and_checked(self):
        with self.assertRaises(ValidationError):
            main.InterviewItem(mode="Visio")
        with self.assertRaises(ValidationError):
            main.InterviewItem(etape="   ")
        with self.assertRaises(ValidationError):
            main.InterviewItem(etape="x" * 61)
        self.assertEqual(main.InterviewItem(etape="Round 2").etape, "Round 2")
        # Étape saisie par la personne (hors liste proposée) : acceptée, espaces retirés.
        self.assertEqual(main.InterviewItem(etape="  Round 3 manager ").etape, "Round 3 manager")

    def test_csv_stages_label(self):
        app = {"interviews": [{"etape": "RH"}, {"etape": "Round 1"}, {"mode": "Visio"}]}
        self.assertEqual(main.interview_stages_label(app), "RH, Round 1")
        self.assertEqual(main.interview_stages_label({}), "")


class TestDesistement(unittest.TestCase):
    """AXE-1318 : un désistement n'enregistre pas de date de réponse employeur."""

    def test_desistement_sets_no_date_reponse(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(db, "ADAPTATIONS_DIR", Path(tmp)),
            patch.object(db, "_get_supabase", return_value=None),
        ):
            db.save_adaptation("a1", {"statut": "candidature_envoyee"}, user_id="u1")
            db.save_adaptation("a2", {"statut": "candidature_envoyee"}, user_id="u1")
            out = db.update_adaptation(
                "a1",
                {"statut": "refus", "refus_raison_type": db.DESISTEMENT_RAISON},
                user_id="u1",
            )
            self.assertFalse(out.get("date_reponse"))
            out = db.update_adaptation("a2", {"statut": "refus"}, user_id="u1")
            self.assertTrue(out.get("date_reponse"))
