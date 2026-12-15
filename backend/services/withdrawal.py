"""Droit de rétractation de l'abonnement Pro (AXE-1634, art. L221-18 et L221-25 du Code de la consommation)."""

from __future__ import annotations

WITHDRAWAL_DAYS = 14
DAY_SECONDS = 86400

# Texte de la case cochée au paiement. Changer le texte = changer la version (preuve dans Stripe).
IMMEDIATE_START_TEXT = (
    "Je demande à commencer tout de suite. "
    "Si je me rétracte dans les 14 jours, je paierai les jours utilisés."
)
IMMEDIATE_START_TEXT_VERSION = "2026-12-14"


def withdrawal_deadline(subscription_start: int) -> int:
    """Fin du délai de rétractation (horodatage Unix) : 14 jours après la souscription."""
    return int(subscription_start) + WITHDRAWAL_DAYS * DAY_SECONDS


def prorata_refund_cents(amount_paid: int, period_start: int, period_end: int, now: int) -> int:
    """
    Montant à rembourser : montant payé x jours restants / jours de la période.
    Seuls les jours entiers écoulés comptent comme utilisés, et l'arrondi au centime
    se fait vers le haut : les deux en faveur du client.
    """
    amount_paid = max(0, int(amount_paid))
    period_days = max(1, round((int(period_end) - int(period_start)) / DAY_SECONDS))
    days_used = min(period_days, max(0, (int(now) - int(period_start)) // DAY_SECONDS))
    remaining = period_days - days_used
    return -(-amount_paid * remaining // period_days)


def euros_label(cents: int) -> str:
    return f"{int(cents) / 100:.2f}".replace(".", ",") + " €"
