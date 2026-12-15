"""AXE-1633 : comptes inactifs 3 ans, prévenance puis suppression 30 jours après."""

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from backend.services import inactive_account_purge as purge
from backend.services.billing_notifications import html_inactive_account_notice

NOW = datetime(2029, 6, 1, tzinfo=timezone.utc)
OLD = NOW - timedelta(days=3 * 365 + 5)
UID = "11111111-1111-1111-1111-111111111111"


def _row(**overrides):
    row = {"user_id": UID, "last_seen_at": OLD, "pro": False, "last_notice_at": None}
    row.update(overrides)
    return row


class TestSelection(unittest.TestCase):
    def test_three_years_without_login_gets_notice(self):
        self.assertTrue(purge.needs_notice(_row(), NOW))

    def test_recent_login_is_skipped(self):
        self.assertFalse(purge.needs_notice(_row(last_seen_at=NOW - timedelta(days=900)), NOW))

    def test_pro_is_never_selected(self):
        self.assertFalse(purge.needs_notice(_row(pro=True), NOW))
        noticed = _row(pro=True, last_notice_at=NOW - timedelta(days=40))
        self.assertFalse(purge.due_for_deletion(noticed, NOW))

    def test_notice_only_once(self):
        self.assertFalse(purge.needs_notice(_row(last_notice_at=NOW - timedelta(days=5)), NOW))

    def test_new_notice_after_a_new_quiet_spell(self):
        row = _row(last_notice_at=OLD - timedelta(days=400))
        self.assertTrue(purge.needs_notice(row, NOW))


class TestDeletion(unittest.TestCase):
    def test_deleted_30_days_after_notice(self):
        self.assertTrue(purge.due_for_deletion(_row(last_notice_at=NOW - timedelta(days=30)), NOW))

    def test_not_before_30_days(self):
        self.assertFalse(purge.due_for_deletion(_row(last_notice_at=NOW - timedelta(days=29)), NOW))

    def test_login_after_notice_cancels_deletion(self):
        notice = NOW - timedelta(days=40)
        row = _row(last_notice_at=notice, last_seen_at=notice + timedelta(days=3))
        self.assertFalse(purge.due_for_deletion(row, NOW))

    def test_no_notice_no_deletion(self):
        self.assertFalse(purge.due_for_deletion(_row(), NOW))


STORE = "backend.services.inactivity_reminder_store"


class TestRunPass(unittest.TestCase):
    def _run(self, rows, *, enabled, recheck=None, claim=1, sent=True):
        with (
            patch(f"{STORE}.inactive_account_rows", side_effect=[rows, recheck or rows]) as load,
            patch(f"{STORE}.stale_invite_rows", return_value=[]),
            patch(f"{STORE}.claim_deletion_notice", return_value=claim) as claim_mock,
            patch(f"{STORE}.auth_email", return_value="a@example.com"),
            patch(f"{STORE}.release_claim") as release,
            patch(
                "backend.services.billing_notifications.send_inactive_account_notice_email",
                return_value=sent,
            ) as send,
            patch("backend.db.get_user_stripe_ids", return_value=("cus_test", None)),
            patch("backend.services.account_delete.delete_my_account") as delete,
            patch.dict("os.environ", {"INACTIVE_ACCOUNT_DELETION_ENABLED": "1" if enabled else ""}),
        ):
            done = purge.run_pass(NOW)
        return done, load, claim_mock, release, send, delete

    def test_notice_is_sent_and_recorded(self):
        done, _load, claim, release, send, delete = self._run([_row()], enabled=True)
        self.assertEqual(done["notices"], 1)
        claim.assert_called_once()
        self.assertEqual(send.call_args.args[1], "01/07/2029")
        release.assert_not_called()
        delete.assert_not_called()

    def test_failed_send_releases_the_claim(self):
        done, _load, _claim, release, _send, _delete = self._run([_row()], enabled=True, sent=False)
        self.assertEqual(done["notices"], 0)
        release.assert_called_once_with(1, kind="deletion_notice")

    def test_due_account_is_deleted_when_enabled(self):
        due = [_row(last_notice_at=NOW - timedelta(days=31))]
        done, _load, claim, _release, send, delete = self._run(due, enabled=True)
        delete.assert_called_once_with(UID, stripe_customer_id="cus_test")
        self.assertEqual(done["deleted"], 1)
        send.assert_not_called()
        claim.assert_not_called()

    def test_flag_off_sends_nothing_and_deletes_nothing(self):
        rows = [_row(), _row(last_notice_at=NOW - timedelta(days=31))]
        done, _load, claim, _release, send, delete = self._run(rows, enabled=False)
        claim.assert_not_called()
        send.assert_not_called()
        delete.assert_not_called()
        self.assertEqual((done["to_notice"], done["due"]), (1, 1))
        self.assertEqual((done["notices"], done["deleted"]), (0, 0))

    def test_login_between_selection_and_deletion_keeps_account(self):
        notice = NOW - timedelta(days=31)
        due = [_row(last_notice_at=notice)]
        back = [_row(last_notice_at=notice, last_seen_at=NOW - timedelta(minutes=1))]
        *_rest, delete = self._run(due, enabled=True, recheck=back)
        delete.assert_not_called()

    def test_deletions_capped_per_pass(self):
        due = [_row(last_notice_at=NOW - timedelta(days=31)) for _ in range(purge.MAX_PER_PASS + 5)]
        with (
            patch(f"{STORE}.inactive_account_rows", side_effect=lambda *a: due),
            patch(f"{STORE}.stale_invite_rows", return_value=[]),
            patch("backend.db.get_user_stripe_ids", return_value=("cus_test", None)),
            patch("backend.services.account_delete.delete_my_account") as delete,
            patch.dict("os.environ", {"INACTIVE_ACCOUNT_DELETION_ENABLED": "1"}),
        ):
            purge.run_pass(NOW)
        self.assertEqual(delete.call_count, purge.MAX_PER_PASS)


INVITED = NOW - timedelta(days=purge.INVITE_DAYS + 1)


def _invite(**overrides):
    row = {
        "user_id": UID,
        "invited_at": INVITED,
        "last_sign_in_at": None,
        "email_confirmed_at": None,
        "pro": False,
    }
    row.update(overrides)
    return row


class TestStaleInvites(unittest.TestCase):
    """AXE-1646 : invitation jamais acceptée, supprimée 6 mois après l'envoi."""

    def test_six_months_old_invite_is_stale(self):
        self.assertTrue(purge.stale_invite(_invite(), NOW))

    def test_recent_invite_is_kept(self):
        recent = NOW - timedelta(days=purge.INVITE_DAYS - 1)
        self.assertFalse(purge.stale_invite(_invite(invited_at=recent), NOW))

    def test_signed_in_or_confirmed_or_pro_is_never_stale(self):
        self.assertFalse(purge.stale_invite(_invite(last_sign_in_at=INVITED), NOW))
        self.assertFalse(purge.stale_invite(_invite(email_confirmed_at=INVITED), NOW))
        self.assertFalse(purge.stale_invite(_invite(pro=True), NOW))

    def test_not_an_invite(self):
        self.assertFalse(purge.stale_invite(_invite(invited_at=None), NOW))

    def _run(self, invites, *, enabled, recheck=None):
        with (
            patch(f"{STORE}.inactive_account_rows", return_value=[]),
            patch(
                f"{STORE}.stale_invite_rows",
                side_effect=[invites, recheck if recheck is not None else invites],
            ),
            patch("backend.services.account_delete.delete_my_account") as delete,
            patch.dict("os.environ", {"INACTIVE_ACCOUNT_DELETION_ENABLED": "1" if enabled else ""}),
        ):
            done = purge.run_pass(NOW)
        return done, delete

    def test_stale_invite_leaves_auth(self):
        done, delete = self._run([_invite()], enabled=True)
        delete.assert_called_once_with(UID)
        self.assertEqual((done["invites_due"], done["invites_deleted"]), (1, 1))

    def test_flag_off_deletes_no_invite(self):
        done, delete = self._run([_invite()], enabled=False)
        delete.assert_not_called()
        self.assertEqual((done["invites_due"], done["invites_deleted"]), (1, 0))

    def test_accepted_since_selection_is_kept(self):
        _done, delete = self._run([_invite()], enabled=True, recheck=[])
        delete.assert_not_called()


class TestRunIfDue(unittest.TestCase):
    def test_never_runs_outside_production(self):
        with (
            patch("backend.config.IS_PRODUCTION", False),
            patch.object(purge, "run_pass") as run,
        ):
            self.assertFalse(purge.run_if_due(now=10**9))
        run.assert_not_called()

    def test_once_per_day(self):
        with (
            patch("backend.config.IS_PRODUCTION", True),
            patch.object(purge, "_last_run", None),
            patch.object(purge, "run_pass") as run,
        ):
            self.assertTrue(purge.run_if_due(now=1000.0))
            self.assertFalse(purge.run_if_due(now=2000.0))
            self.assertTrue(purge.run_if_due(now=1000.0 + 24 * 3600))
        self.assertEqual(run.call_count, 2)


class TestEmail(unittest.TestCase):
    def test_mail_has_login_link_and_date(self):
        html = html_inactive_account_notice("https://job.axelproject.fr", "01/07/2029")
        self.assertIn("https://job.axelproject.fr/login", html)
        self.assertIn("01/07/2029", html)
        self.assertNotIn("\u2014", html)


if __name__ == "__main__":
    unittest.main()
