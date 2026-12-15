"""Comptes inactifs depuis 3 ans : prévenance, puis suppression 30 jours après (AXE-1633).

Dernière connexion = `auth.users.last_sign_in_at` (à défaut `created_at`).
Un compte Pro n'est jamais concerné. Une connexion après la prévenance annule la
suppression ; si le compte redevient inactif 3 ans, une nouvelle prévenance part.

La suppression appelle `delete_my_account`, comme la suppression demandée par
l'utilisateur. Tant que INACTIVE_ACCOUNT_DELETION_ENABLED n'est pas à 1, la passe
n'envoie rien et ne supprime rien : elle compte seulement les comptes éligibles.
Les journaux ne contiennent que des totaux.

Invitations jamais acceptées (AXE-1646) : un utilisateur Auth invité, jamais connecté
et sans adresse confirmée, est supprimé 6 mois après l'invitation (`invited_at`), sans
prévenance. Même interrupteur et même plafond par passe que les comptes inactifs.
"""

from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timedelta, timezone

from backend.services.inactivity_reminders import as_utc

logger = logging.getLogger(__name__)

INACTIVE_DAYS = 3 * 365
NOTICE_DAYS = 30
MAX_PER_PASS = 50
INVITE_DAYS = 183  # 6 mois
_INTERVAL_SEC = 24 * 3600

_last_run: float | None = None


def deletion_enabled() -> bool:
    return os.getenv("INACTIVE_ACCOUNT_DELETION_ENABLED", "").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )


def needs_notice(row: dict, now: datetime) -> bool:
    """Inactif depuis 3 ans, pas Pro, et pas déjà prévenu pour cette période d'inactivité."""
    seen = as_utc(row.get("last_seen_at"))
    if row.get("pro") or seen is None or seen > now - timedelta(days=INACTIVE_DAYS):
        return False
    notice = as_utc(row.get("last_notice_at"))
    return notice is None or notice < seen


def due_for_deletion(row: dict, now: datetime) -> bool:
    """Prévenu il y a au moins 30 jours, sans connexion depuis la prévenance."""
    seen = as_utc(row.get("last_seen_at"))
    notice = as_utc(row.get("last_notice_at"))
    if row.get("pro") or seen is None or notice is None:
        return False
    return seen < notice and notice <= now - timedelta(days=NOTICE_DAYS)


def stale_invite(row: dict, now: datetime) -> bool:
    """Invité il y a 6 mois, jamais connecté, adresse jamais confirmée, pas Pro."""
    invited = as_utc(row.get("invited_at"))
    if row.get("pro") or row.get("last_sign_in_at") or row.get("email_confirmed_at"):
        return False
    return invited is not None and invited <= now - timedelta(days=INVITE_DAYS)


def deletion_date_label(notice_at: datetime) -> str:
    return (notice_at + timedelta(days=NOTICE_DAYS)).strftime("%d/%m/%Y")


def _send_notice(user_id: str, now: datetime) -> bool:
    from backend.config import FRONTEND_URL, RESEND_API_KEY, RESEND_FROM_EMAIL
    from backend.services import billing_notifications
    from backend.services import inactivity_reminder_store as store

    cutoff = now - timedelta(days=INACTIVE_DAYS)
    claim_id = store.claim_deletion_notice(
        user_id, cutoff=cutoff, accept=lambda row: needs_notice(row, now)
    )
    if claim_id is None:
        return False
    address = store.auth_email(user_id)
    ok = bool(address) and billing_notifications.send_inactive_account_notice_email(
        address,
        deletion_date_label(now),
        RESEND_API_KEY,
        RESEND_FROM_EMAIL,
        FRONTEND_URL,
    )
    if not ok:
        store.release_claim(claim_id, kind="deletion_notice")
    return ok


def _delete_if_still_due(user_id: str, now: datetime) -> bool:
    from backend.db import get_user_stripe_ids
    from backend.services import inactivity_reminder_store as store
    from backend.services.account_delete import delete_my_account

    cutoff = now - timedelta(days=INACTIVE_DAYS)
    # Relecture juste avant : une connexion depuis la sélection annule la suppression.
    rows = store.inactive_account_rows(cutoff, user_id)
    if not rows or not due_for_deletion(rows[0], now):
        return False
    # Les comptes Pro sont exclus : le client Stripe n'a plus rien de facturable (AXE-1544).
    customer_id, _sub_id = get_user_stripe_ids(user_id)
    delete_my_account(user_id, stripe_customer_id=customer_id)
    return True


def _delete_invite_if_still_stale(user_id: str, now: datetime) -> bool:
    from backend.services import inactivity_reminder_store as store
    from backend.services.account_delete import delete_my_account

    # Relecture juste avant : une acceptation depuis la sélection annule la suppression.
    rows = store.stale_invite_rows(now - timedelta(days=INVITE_DAYS), user_id)
    if not rows or not stale_invite(rows[0], now):
        return False
    delete_my_account(user_id)
    return True


def run_pass(now: datetime | None = None) -> dict[str, int]:
    from backend.services import inactivity_reminder_store as store

    moment = as_utc(now or datetime.now(timezone.utc))
    rows = store.inactive_account_rows(moment - timedelta(days=INACTIVE_DAYS))
    to_notice = [r for r in rows if needs_notice(r, moment)]
    due = [r for r in rows if due_for_deletion(r, moment)]
    invites = [
        r
        for r in store.stale_invite_rows(moment - timedelta(days=INVITE_DAYS))
        if stale_invite(r, moment)
    ]
    done = {
        "to_notice": len(to_notice),
        "due": len(due),
        "invites_due": len(invites),
        "notices": 0,
        "deleted": 0,
        "invites_deleted": 0,
        "failed": 0,
    }
    # Une prévenance ne doit jamais annoncer une suppression qui n'aura pas lieu.
    if not deletion_enabled():
        logger.info("comptes inactifs (suppression coupée, rien envoyé): %s", done)
        return done
    for row in to_notice[:MAX_PER_PASS]:
        try:
            if _send_notice(str(row["user_id"]), moment):
                done["notices"] += 1
        except Exception as exc:
            done["failed"] += 1
            logger.warning("inactive account notice failed: %s", type(exc).__name__)
    for row in due[:MAX_PER_PASS]:
        try:
            if _delete_if_still_due(str(row["user_id"]), moment):
                done["deleted"] += 1
        except Exception as exc:
            done["failed"] += 1
            logger.warning("inactive account delete failed: %s", type(exc).__name__)
    for row in invites[:MAX_PER_PASS]:
        try:
            if _delete_invite_if_still_stale(str(row["user_id"]), moment):
                done["invites_deleted"] += 1
        except Exception as exc:
            done["failed"] += 1
            logger.warning("stale invite delete failed: %s", type(exc).__name__)
    logger.info("comptes inactifs: %s", done)
    return done


def run_if_due(now: float | None = None) -> bool:
    """Au plus une passe par 24 h et par processus. Jamais hors production (backend local = base de prod)."""
    from backend.config import IS_PRODUCTION

    global _last_run
    if not IS_PRODUCTION:
        return False
    moment = time.monotonic() if now is None else now
    if _last_run is not None and moment - _last_run < _INTERVAL_SEC:
        return False
    _last_run = moment
    run_pass()
    return True
