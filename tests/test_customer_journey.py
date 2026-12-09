"""AXE-1401 : étapes, sources et entonnoir des parcours clients."""

import unittest
from datetime import datetime, timedelta, timezone

from backend.services.customer_journey import (
    DIRECT,
    account_from_row,
    first_source,
    source_label,
    summarize,
)

T0 = datetime(2026, 12, 4, 11, 6, tzinfo=timezone.utc)


def _row(**over):
    row = {
        "user_id": "e909ca64-7d1c-4100-be6c-1d8c7fd30690",
        "created_at": T0,
        "provider": "google",
        "plan": "free",
        "plan_updated_at": T0,
        "cv_at": None,
        "adapt_at": None,
        "download_at": None,
        "return_at": None,
        "last_at": None,
        "n_events": 0,
        "n_sessions": 0,
        "n_adaptations": 0,
        "n_downloads": 0,
        "sources": None,
    }
    row.update(over)
    return row


class TestSources(unittest.TestCase):
    def test_oauth_return_and_own_domain_are_skipped(self):
        self.assertEqual(
            first_source(["accounts.google.com", "job.axelproject.fr", "chatgpt.com"]), "ChatGPT"
        )
        self.assertIsNone(source_label("accounts.google.fr"))

    def test_subdomains_are_merged(self):
        self.assertEqual(source_label("l.instagram.com"), "Instagram")
        self.assertEqual(source_label("www.google.com"), "Google")
        self.assertEqual(source_label("www.perplexity.ai"), "Perplexity")

    def test_unknown_host_is_kept(self):
        self.assertEqual(source_label("welcometothejungle.com"), "welcometothejungle.com")

    def test_nothing_useful_is_direct(self):
        self.assertEqual(first_source(None), DIRECT)
        self.assertEqual(first_source(["localhost", None]), DIRECT)


class TestAccount(unittest.TestCase):
    def test_stage_is_last_step_reached(self):
        account = account_from_row(
            _row(cv_at=T0 + timedelta(minutes=1), adapt_at=T0 + timedelta(minutes=2))
        )
        self.assertEqual(account["stage"], "adapt")
        self.assertIsNone(account["steps"]["download"])

    def test_pro_needs_pro_plan(self):
        self.assertIsNone(account_from_row(_row())["steps"]["pro"])
        self.assertEqual(account_from_row(_row(plan="pro"))["stage"], "pro")

    def test_new_account_without_events(self):
        account = account_from_row(_row())
        self.assertEqual(account["stage"], "created")
        self.assertEqual(account["source"], DIRECT)


class TestSummarize(unittest.TestCase):
    def test_funnel_sources_and_median(self):
        accounts = [
            account_from_row(
                _row(
                    sources=["chatgpt.com"],
                    cv_at=T0,
                    adapt_at=T0 + timedelta(minutes=2),
                )
            ),
            account_from_row(
                _row(sources=["chatgpt.com"], cv_at=T0, adapt_at=T0 + timedelta(minutes=6))
            ),
            account_from_row(_row()),
        ]
        out = summarize(accounts)
        counts = {step["key"]: step["count"] for step in out["funnel"]}
        self.assertEqual(out["total"], 3)
        self.assertEqual(counts["created"], 3)
        self.assertEqual(counts["cv"], 2)
        self.assertEqual(counts["adapt"], 2)
        self.assertEqual(counts["download"], 0)
        self.assertEqual(out["sources"][0], {"source": "ChatGPT", "count": 2, "adapted": 2})
        self.assertEqual(out["median_minutes_to_adapt"], 4.0)

    def test_empty_period(self):
        out = summarize([])
        self.assertEqual(out["total"], 0)
        self.assertIsNone(out["median_minutes_to_adapt"])
        self.assertTrue(all(step["rate"] == 0 for step in out["funnel"]))


if __name__ == "__main__":
    unittest.main()
