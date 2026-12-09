"""AXE-1321 : objectif de candidatures stocké dans user_plans.application_goal."""

import unittest
from unittest.mock import MagicMock, patch

from pydantic import ValidationError

from backend import db, main


class TestApplicationGoalBody(unittest.TestCase):
    def test_valid_and_invalid_goals(self):
        self.assertEqual(
            main.ApplicationGoalBody(goal={"target": 5, "period": "week"}).goal.target, 5
        )
        self.assertIsNone(main.ApplicationGoalBody(goal=None).goal)
        for bad in ({"target": 0, "period": "day"}, {"target": 5, "period": "year"}):
            with self.assertRaises(ValidationError):
                main.ApplicationGoalBody(goal=bad)


class TestApplicationGoalStorage(unittest.TestCase):
    def _sb(self, existing_rows):
        sb = MagicMock()
        table = sb.table.return_value
        table.select.return_value.eq.return_value.limit.return_value.execute.return_value = (
            MagicMock(data=existing_rows)
        )
        return sb, table

    def test_set_updates_existing_row(self):
        sb, table = self._sb([{"user_id": "u1"}])
        with patch.object(db, "_get_supabase", return_value=sb):
            db.set_application_goal("u1", {"target": 3, "period": "day"})
        table.update.assert_called_once_with({"application_goal": {"target": 3, "period": "day"}})
        table.insert.assert_not_called()

    def test_set_inserts_free_row_when_missing(self):
        sb, table = self._sb([])
        with patch.object(db, "_get_supabase", return_value=sb):
            db.set_application_goal("u1", None)
        table.insert.assert_called_once_with(
            {"user_id": "u1", "plan": "free", "application_goal": None}
        )

    def test_get_returns_none_on_error_or_missing(self):
        sb = MagicMock()
        sb.table.side_effect = RuntimeError("colonne absente")
        with patch.object(db, "_get_supabase", return_value=sb):
            self.assertIsNone(db.get_application_goal("u1"))
        sb, _ = self._sb([{"application_goal": {"target": 2, "period": "month"}}])
        with patch.object(db, "_get_supabase", return_value=sb):
            self.assertEqual(db.get_application_goal("u1"), {"target": 2, "period": "month"})
