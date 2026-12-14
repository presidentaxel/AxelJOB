"""Rétractation de l'abonnement Pro (AXE-1634). Stripe et Resend simulés, aucun appel réel."""

import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from backend import main
from backend.services import billing_notifications
from backend.services.withdrawal import (
    DAY_SECONDS,
    euros_label,
    prorata_refund_cents,
    withdrawal_deadline,
)


def _ts(y, m, d):
    return int(datetime(y, m, d, tzinfo=timezone.utc).timestamp())


JAN_1 = _ts(2027, 1, 1)
FEB_1 = _ts(2027, 2, 1)  # mois de 31 jours
APR_1 = _ts(2027, 4, 1)  # trimestre de 90 jours


class TestProrataRefund(unittest.TestCase):
    def test_day_0_refunds_everything(self):
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, JAN_1), 1000)
        self.assertEqual(prorata_refund_cents(2500, JAN_1, APR_1, JAN_1 + 3600), 2500)

    def test_day_13_monthly(self):
        # 1000 x 18 / 31 = 580,64... arrondi vers le haut
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, JAN_1 + 13 * DAY_SECONDS), 581)

    def test_day_13_quarterly(self):
        # 2500 x 77 / 90 = 2138,88...
        self.assertEqual(prorata_refund_cents(2500, JAN_1, APR_1, JAN_1 + 13 * DAY_SECONDS), 2139)

    def test_started_day_is_not_counted(self):
        """Fin du jour 13 : toujours 13 jours utilisés, pas 14."""
        now = JAN_1 + 14 * DAY_SECONDS - 1
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, now), 581)

    def test_rounding_in_favour_of_client(self):
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, JAN_1 + DAY_SECONDS), 968)
        # Montant exact : pas d'arrondi en trop.
        start, end = JAN_1, JAN_1 + 30 * DAY_SECONDS
        self.assertEqual(prorata_refund_cents(3000, start, end, start + 15 * DAY_SECONDS), 1500)

    def test_bounds(self):
        self.assertEqual(prorata_refund_cents(0, JAN_1, FEB_1, JAN_1), 0)
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, FEB_1 + DAY_SECONDS), 0)
        self.assertEqual(prorata_refund_cents(1000, JAN_1, FEB_1, JAN_1 - DAY_SECONDS), 1000)

    def test_deadline_and_label(self):
        self.assertEqual(withdrawal_deadline(JAN_1), _ts(2027, 1, 15))
        self.assertEqual(euros_label(581), "5,81 €")


class _FakeRequest:
    def __init__(self):
        self.headers = {}
        self.state = SimpleNamespace()


def _sub(start=JAN_1, customer="cus_123", status="active"):
    return {
        "id": "sub_456",
        "customer": customer,
        "status": status,
        "start_date": start,
        "latest_invoice": "in_789",
        "items": {"data": [{"current_period_start": JAN_1, "current_period_end": FEB_1}]},
    }


def _invoice(amount_paid=1000):
    return {
        "id": "in_789",
        "amount_paid": amount_paid,
        "payments": {
            "data": [
                {"status": "paid", "payment": {"type": "payment_intent", "payment_intent": "pi_1"}}
            ]
        },
    }


class TestWithdrawEndpoint(unittest.TestCase):
    def _call(self, sub, invoice=None, now=JAN_1 + 13 * DAY_SECONDS):
        client = MagicMock()
        client.subscriptions.retrieve.return_value = sub
        client.invoices.retrieve.return_value = invoice or _invoice()
        self.client = client
        with (
            patch.object(main, "_require_user_id", return_value="user_1"),
            patch.object(main, "STRIPE_SECRET_KEY", "sk_test"),
            patch.object(main, "RESEND_API_KEY", "re_test"),
            patch.object(main, "get_paywall_disabled", return_value=False),
            patch.object(main, "_stripe_client", return_value=client),
            patch.object(main, "_resolve_pro_subscription_id", return_value=("cus_123", "sub_456")),
            patch.object(main, "set_user_plan") as self.set_plan,
            patch.object(main, "_get_user_email_from_jwt", return_value="a@b.c"),
            patch.object(billing_notifications, "send_withdrawal_confirmed_email") as self.mail,
            patch.object(main._time, "time", return_value=now),
        ):
            return main.api_withdraw_subscription(_FakeRequest())

    def test_refunds_cancels_and_reverts_to_free(self):
        out = self._call(_sub())
        self.assertEqual(out["refund_cents"], 581)
        self.client.refunds.create.assert_called_once()
        kwargs = self.client.refunds.create.call_args.kwargs
        self.assertEqual(kwargs["params"]["payment_intent"], "pi_1")
        self.assertEqual(kwargs["params"]["amount"], 581)
        self.assertEqual(kwargs["options"], {"idempotency_key": "withdrawal-sub_456"})
        self.client.subscriptions.cancel.assert_called_once()
        self.assertEqual(self.client.subscriptions.cancel.call_args.args[0], "sub_456")
        self.set_plan.assert_called_once_with("user_1", "free", stripe_subscription_id="")
        self.assertEqual(self.mail.call_args.kwargs["refund_label"], "5,81 €")
        self.assertEqual(self.mail.call_args.kwargs["to_email"], "a@b.c")

    def test_refused_after_14_days(self):
        with self.assertRaises(HTTPException) as ctx:
            self._call(_sub(), now=withdrawal_deadline(JAN_1))
        self.assertEqual(ctx.exception.status_code, 400)
        self.client.refunds.create.assert_not_called()
        self.client.subscriptions.cancel.assert_not_called()
        self.set_plan.assert_not_called()

    def test_free_invoice_cancels_without_refund(self):
        out = self._call(_sub(), invoice=_invoice(amount_paid=0))
        self.assertEqual(out["refund_cents"], 0)
        self.client.refunds.create.assert_not_called()
        self.client.subscriptions.cancel.assert_called_once()

    def test_other_customer_is_refused(self):
        with self.assertRaises(HTTPException) as ctx:
            self._call(_sub(customer="cus_other"))
        self.assertEqual(ctx.exception.status_code, 403)
        self.client.subscriptions.cancel.assert_not_called()

    def test_missing_payment_does_not_cancel(self):
        """Sans paiement à rembourser, on n'arrête rien : l'utilisateur garde Pro et réessaie."""
        invoice = {**_invoice(), "payments": {"data": []}}
        with self.assertRaises(HTTPException) as ctx:
            self._call(_sub(), invoice=invoice)
        self.assertEqual(ctx.exception.status_code, 500)
        self.client.subscriptions.cancel.assert_not_called()


class TestSnapshotWithdrawalUntil(unittest.TestCase):
    def test_snapshot_exposes_deadline(self):
        client = MagicMock()
        client.subscriptions.retrieve.return_value = _sub()
        main._STRIPE_SNAPSHOT_CACHE.invalidate("sub_456")
        snap = main._stripe_subscription_snapshot_dict(client, "sub_456")
        main._STRIPE_SNAPSHOT_CACHE.invalidate("sub_456")
        self.assertEqual(snap["withdrawal_until"], withdrawal_deadline(JAN_1))


class TestWithdrawalEmail(unittest.TestCase):
    def test_email_mentions_refund(self):
        html = billing_notifications.html_email_withdrawal_confirmed("5,81 €")
        self.assertIn("5,81 €", html)
        self.assertIn("rétractation", html)


if __name__ == "__main__":
    unittest.main()
