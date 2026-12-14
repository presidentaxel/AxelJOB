#!/usr/bin/env python3
"""Supprime les clients Stripe des comptes gratuits qui n'ont jamais payé (AXE-1544).

Avant AXE-1544, chaque compte gratuit recevait un client Stripe et un abonnement
à 0 €. Ce script les retrouve et, seulement avec --delete, les supprime dans
Stripe puis efface stripe_customer_id et stripe_subscription_id en base.

Usage (dans le conteneur backend, avec les variables de prod) :

    python -m backend.scripts.purge_free_stripe_customers            # simulation
    python -m backend.scripts.purge_free_stripe_customers --delete   # suppression

La sortie ne donne que des comptes agrégés : aucun e-mail, nom ni identifiant.

Un client est gardé s'il a l'un de ces signes :
- pas de metadata user_id (pas créé par l'app pour un compte) ;
- créé il y a moins de 2 jours (Checkout peut-être en cours) ;
- un abonnement autre que le price Free à 0 €, quel que soit son état ;
- une facture payée d'un montant non nul ;
- un paiement (charge), même échoué ;
- un compte Pro en base.
"""

from __future__ import annotations

import argparse
import sys
import time
from collections import Counter

_MIN_AGE_SEC = 2 * 24 * 3600


def _attr(obj, name: str):
    if obj is None:
        return None
    if isinstance(obj, dict):
        return obj.get(name)
    return getattr(obj, name, None)


def _items(result) -> list:
    pager = _attr(result, "auto_paging_iter")
    if callable(pager):
        return list(pager())
    return list(_attr(result, "data") or [])


def _price_id(sub) -> str | None:
    data = _attr(_attr(sub, "items"), "data") or []
    price = _attr(data[0], "price") if data else None
    if isinstance(price, str):
        return price
    found = _attr(price, "id")
    return str(found) if found else None


def keep_reason(client, customer, free_price: str, now: float) -> str | None:
    """Raison de garder le client, ou None s'il peut être supprimé."""
    meta = _attr(customer, "metadata") or {}
    if not (_attr(meta, "user_id") or "").strip():
        return "sans_user_id"
    if now - float(_attr(customer, "created") or 0) < _MIN_AGE_SEC:
        return "trop_recent"
    cid = _attr(customer, "id")
    subs = client.subscriptions.list(params={"customer": cid, "status": "all", "limit": 100})
    for sub in _items(subs):
        if not free_price or _price_id(sub) != free_price:
            return "abonnement_payant"
    invoices = client.invoices.list(params={"customer": cid, "status": "paid", "limit": 100})
    for invoice in _items(invoices):
        if int(_attr(invoice, "amount_paid") or 0) > 0:
            return "facture_payee"
    charges = client.charges.list(params={"customer": cid, "limit": 1})
    if _attr(charges, "data"):
        return "paiement"
    return None


def _plan_rows(sb, customer_id: str) -> list:
    res = (
        sb.table("user_plans")
        .select("user_id, plan")
        .eq("stripe_customer_id", customer_id)
        .execute()
    )
    return list(res.data or [])


def run(client, sb, free_price: str, delete: bool, now: float | None = None) -> Counter:
    """Parcourt les clients Stripe et compte (ou supprime) les clients gratuits."""
    now = time.time() if now is None else now
    counts: Counter = Counter()
    for customer in _items(client.customers.list(params={"limit": 100})):
        counts["clients_lus"] += 1
        cid = str(_attr(customer, "id") or "")
        try:
            reason = keep_reason(client, customer, free_price, now)
            rows = _plan_rows(sb, cid) if reason is None else []
            if reason is None and any(r.get("plan") == "pro" for r in rows):
                reason = "compte_pro_en_base"
        except Exception:
            counts["erreurs"] += 1
            continue
        if reason:
            counts[f"gardes_{reason}"] += 1
            continue
        counts["a_supprimer"] += 1
        counts["lignes_en_base"] += len(rows)
        if not delete:
            continue
        try:
            client.customers.delete(cid)
            counts["supprimes_stripe"] += 1
        except Exception:
            counts["erreurs"] += 1
            continue
        try:
            (
                sb.table("user_plans")
                .update({"stripe_customer_id": None, "stripe_subscription_id": None})
                .eq("stripe_customer_id", cid)
                .neq("plan", "pro")
                .execute()
            )
            counts["lignes_effacees"] += len(rows)
        except Exception:
            counts["erreurs_base"] += 1
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--dry-run",
        action="store_true",
        help="Simulation : compte sans rien supprimer (par défaut).",
    )
    mode.add_argument(
        "--delete",
        action="store_true",
        help="Supprime vraiment les clients dans Stripe et efface les ids en base.",
    )
    args = parser.parse_args(argv)

    from backend.config import STRIPE_PRICE_ID_FREE, STRIPE_SECRET_KEY
    from backend.db import _get_supabase
    from backend.services.billing_notifications import stripe_client

    if not STRIPE_SECRET_KEY:
        print("STRIPE_SECRET_KEY manquant.", file=sys.stderr)
        return 1
    if not STRIPE_PRICE_ID_FREE:
        print("STRIPE_PRICE_ID_FREE manquant : impossible de reconnaître le Free.", file=sys.stderr)
        return 1
    sb = _get_supabase()
    if sb is None:
        print("Supabase indisponible.", file=sys.stderr)
        return 1
    counts = run(stripe_client(STRIPE_SECRET_KEY), sb, STRIPE_PRICE_ID_FREE, args.delete)
    print("Mode :", "suppression" if args.delete else "simulation (rien n'est supprimé)")
    for key in sorted(counts):
        print(f"{key} : {counts[key]}")
    return 0 if not counts.get("erreurs") and not counts.get("erreurs_base") else 2


if __name__ == "__main__":
    raise SystemExit(main())
