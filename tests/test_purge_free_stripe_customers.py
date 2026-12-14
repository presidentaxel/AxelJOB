"""Script de suppression des clients Stripe gratuits (AXE-1544), Stripe et base simulés."""

from types import SimpleNamespace
from unittest.mock import MagicMock

from backend.scripts import purge_free_stripe_customers as purge

FREE = "price_free"
NOW = 1_800_000_000.0
OLD = NOW - 30 * 24 * 3600


def _sub(price):
    return SimpleNamespace(items=SimpleNamespace(data=[SimpleNamespace(price=price)]))


def _customer(cid, user_id="u", created=OLD):
    return SimpleNamespace(id=cid, created=created, metadata={"user_id": user_id})


def _client(customers, subs=None, invoices=None, charges=None):
    client = MagicMock()
    client.customers.list.return_value = SimpleNamespace(data=customers)
    client.subscriptions.list.side_effect = lambda params: SimpleNamespace(
        data=(subs or {}).get(params["customer"], [])
    )
    client.invoices.list.side_effect = lambda params: SimpleNamespace(
        data=(invoices or {}).get(params["customer"], [])
    )
    client.charges.list.side_effect = lambda params: SimpleNamespace(
        data=(charges or {}).get(params["customer"], [])
    )
    return client


def _sb(rows_by_customer):
    sb = MagicMock()
    sb.updates = []

    def table(_name):
        query = MagicMock()
        query.select.return_value.eq.side_effect = lambda _col, cid: SimpleNamespace(
            execute=lambda: SimpleNamespace(data=rows_by_customer.get(cid, []))
        )

        def update(values):
            chain = MagicMock()
            chain.eq.side_effect = lambda _col, cid: SimpleNamespace(
                neq=lambda col, val: SimpleNamespace(
                    execute=lambda: sb.updates.append((values, cid, col, val))
                )
            )
            return chain

        query.update.side_effect = update
        return query

    sb.table.side_effect = table
    return sb


def _scenario():
    customers = [
        _customer("cus_free"),
        _customer("cus_paid_sub"),
        _customer("cus_invoice"),
        _customer("cus_charge"),
        _customer("cus_recent", created=NOW - 3600),
        _customer("cus_other", user_id=""),
        _customer("cus_pro_db"),
    ]
    client = _client(
        customers,
        subs={"cus_free": [_sub(FREE)], "cus_paid_sub": [_sub("price_pro")]},
        invoices={"cus_invoice": [SimpleNamespace(amount_paid=900)], "cus_free": []},
        charges={"cus_charge": [SimpleNamespace(id="ch_1")]},
    )
    sb = _sb({"cus_free": [{"plan": "free"}], "cus_pro_db": [{"plan": "pro"}]})
    return client, sb


def test_dry_run_counts_without_deleting():
    client, sb = _scenario()
    counts = purge.run(client, sb, FREE, delete=False, now=NOW)
    assert counts["clients_lus"] == 7
    assert counts["a_supprimer"] == 1
    assert counts["gardes_abonnement_payant"] == 1
    assert counts["gardes_facture_payee"] == 1
    assert counts["gardes_paiement"] == 1
    assert counts["gardes_trop_recent"] == 1
    assert counts["gardes_sans_user_id"] == 1
    assert counts["gardes_compte_pro_en_base"] == 1
    client.customers.delete.assert_not_called()


def test_delete_removes_only_free_customers_and_clears_ids():
    client, sb = _scenario()
    counts = purge.run(client, sb, FREE, delete=True, now=NOW)
    client.customers.delete.assert_called_once_with("cus_free")
    assert counts["supprimes_stripe"] == 1
    assert counts["lignes_effacees"] == 1
    assert sb.updates == [
        ({"stripe_customer_id": None, "stripe_subscription_id": None}, "cus_free", "plan", "pro")
    ]


def test_zero_euro_paid_invoice_is_not_a_payment():
    client = _client(
        [_customer("cus_free")],
        subs={"cus_free": [_sub(FREE)]},
        invoices={"cus_free": [SimpleNamespace(amount_paid=0)]},
    )
    assert purge.keep_reason(client, client.customers.list().data[0], FREE, NOW) is None
