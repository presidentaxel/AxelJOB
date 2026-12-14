"""Client Stripe créé au passage en Pro seulement (AXE-1544)."""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from backend.services import stripe_customer

FREE_PRICE = "price_1USHy0JGqri52lIWa3xd5Ha3"


def _reset_failures():
    stripe_customer._failed_until.clear()


def test_existing_customer_is_reused():
    _reset_failures()
    with (
        patch.object(stripe_customer, "get_user_stripe_ids", return_value=("cus_123", None)),
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "stripe_client") as factory,
    ):
        assert stripe_customer.ensure_stripe_customer("user-1", "a@b.c") == "cus_123"
    factory.assert_not_called()


def test_creates_customer_without_any_subscription():
    """AXE-1544 : au Checkout, un client seul, plus d'abonnement à 0 €."""
    _reset_failures()
    client = MagicMock()
    client.customers.search.return_value = SimpleNamespace(data=[])
    client.checkout.sessions.list.return_value = SimpleNamespace(data=[])
    client.customers.create.return_value = SimpleNamespace(id="cus_new")
    with (
        patch.object(stripe_customer, "get_user_stripe_ids", return_value=(None, None)),
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "STRIPE_PRICE_ID_FREE", FREE_PRICE),
        patch.object(stripe_customer, "stripe_client", return_value=client),
        patch.object(stripe_customer, "attach_user_stripe_ids") as attach,
    ):
        assert stripe_customer.ensure_stripe_customer("user-1", "a@b.c") == "cus_new"
    client.customers.create.assert_called_once()
    assert client.customers.create.call_args.kwargs["params"]["metadata"] == {"user_id": "user-1"}
    client.subscriptions.create.assert_not_called()
    attach.assert_called_once_with("user-1", "cus_new")


def test_cancel_free_subscriptions_keeps_the_pro_one():
    client = MagicMock()
    client.subscriptions.list.return_value = SimpleNamespace(
        data=[
            SimpleNamespace(
                id="sub_free",
                items=SimpleNamespace(data=[SimpleNamespace(price=SimpleNamespace(id=FREE_PRICE))]),
            ),
            SimpleNamespace(
                id="sub_pro",
                items=SimpleNamespace(
                    data=[SimpleNamespace(price=SimpleNamespace(id="price_pro"))]
                ),
            ),
        ]
    )
    with (
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "STRIPE_PRICE_ID_FREE", FREE_PRICE),
        patch.object(stripe_customer, "stripe_client", return_value=client),
    ):
        stripe_customer.cancel_free_subscriptions("cus_123", "sub_pro")
    client.subscriptions.cancel.assert_called_once_with("sub_free")


def test_stripe_failure_does_not_raise_and_retries_later():
    _reset_failures()
    client = MagicMock()
    client.customers.search.side_effect = RuntimeError("stripe down")
    with (
        patch.object(stripe_customer, "get_user_stripe_ids", return_value=(None, None)),
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "STRIPE_PRICE_ID_FREE", FREE_PRICE),
        patch.object(stripe_customer, "stripe_client", return_value=client),
        patch.object(stripe_customer, "attach_user_stripe_ids") as set_plan,
    ):
        assert stripe_customer.ensure_stripe_customer("user-1") is None
        assert stripe_customer.ensure_stripe_customer("user-1") is None
    set_plan.assert_not_called()
    assert client.customers.search.call_count == 1


def test_lookup_without_create_does_not_open_a_customer():
    _reset_failures()
    client = MagicMock()
    client.customers.search.return_value = SimpleNamespace(data=[])
    client.checkout.sessions.list.return_value = SimpleNamespace(data=[])
    with (
        patch.object(stripe_customer, "get_user_stripe_ids", return_value=(None, None)),
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "stripe_client", return_value=client),
        patch.object(stripe_customer, "attach_user_stripe_ids") as attach,
    ):
        assert stripe_customer.ensure_stripe_customer("user-1", create_if_missing=False) is None
    client.customers.create.assert_not_called()
    client.subscriptions.create.assert_not_called()
    attach.assert_not_called()


def test_checkout_pages_are_walked_before_creating_a_customer():
    _reset_failures()
    client = MagicMock()
    client.customers.search.return_value = SimpleNamespace(data=[])
    client.checkout.sessions.list.return_value = SimpleNamespace(
        data=[],
        auto_paging_iter=lambda: [
            SimpleNamespace(client_reference_id="user-1", customer="cus_old"),
        ],
    )
    with (
        patch.object(stripe_customer, "get_user_stripe_ids", return_value=(None, None)),
        patch.object(stripe_customer, "STRIPE_SECRET_KEY", "sk_test"),
        patch.object(stripe_customer, "STRIPE_PRICE_ID_FREE", FREE_PRICE),
        patch.object(stripe_customer, "stripe_client", return_value=client),
        patch.object(stripe_customer, "attach_user_stripe_ids"),
    ):
        assert stripe_customer.ensure_stripe_customer("user-1") == "cus_old"
    client.customers.create.assert_not_called()
