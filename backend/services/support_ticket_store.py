"""Tickets support et retours de résiliation en base (AXE-1546).

Le texte saisi par l'utilisateur reste dans `support_tickets` : il ne part ni par e-mail
ni dans les journaux. Lecture réservée aux admins. Conservation : 12 mois.
"""

from __future__ import annotations

import logging
import re

logger = logging.getLogger(__name__)

_USER_ID = re.compile(r"^[0-9a-fA-F-]{32,36}$")

CANCEL_REASONS = ("trop_cher", "pas_utile", "autre")
RETENTION_MONTHS = 12


class SupportTicketUnavailable(Exception):
    pass


def cancel_reason_code(reason: str | None) -> str | None:
    """Motif de la liste uniquement : toute autre valeur devient « autre »."""
    value = (reason or "").strip()
    if not value:
        return None
    return value if value in CANCEL_REASONS else "autre"


def _pool():
    from backend.supabase_pg import get_pool

    pool = get_pool()
    if not pool:
        raise SupportTicketUnavailable("unavailable")
    return pool


def save_support_ticket(
    user_id: str,
    *,
    kind: str = "ticket",
    subject: str | None = None,
    message: str | None = None,
    reason: str | None = None,
) -> int:
    """Enregistre la ligne et renvoie son id. Purge au-delà de 12 mois."""
    uid = (user_id or "").strip()
    if not _USER_ID.match(uid):
        raise SupportTicketUnavailable("invalid_user")
    pool = _pool()
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute(
                "DELETE FROM public.support_tickets "
                "WHERE created_at < now() - interval '12 months'"
            )
            cur.execute(
                """
                INSERT INTO public.support_tickets (user_id, kind, reason, subject, message)
                VALUES (%s::uuid, %s, %s, %s, %s)
                RETURNING id
                """,
                (uid, kind, reason, subject, message),
            )
            row = cur.fetchone()
            conn.commit()
        return int(row[0])
    except Exception as exc:
        logger.info("save_support_ticket failed: %s", type(exc).__name__)
        raise SupportTicketUnavailable("unavailable") from exc


def list_support_tickets(*, limit: int = 100) -> list[dict]:
    """Derniers tickets et retours, avec l'e-mail du compte pour pouvoir répondre."""
    cap = max(1, min(int(limit), 200))
    pool = _pool()
    try:
        from psycopg.rows import dict_row

        with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                """
                SELECT t.id, t.user_id::text AS user_id, u.email, t.kind, t.reason,
                       t.subject, t.message, t.created_at
                FROM public.support_tickets t
                LEFT JOIN auth.users u ON u.id = t.user_id
                WHERE t.created_at >= now() - interval '12 months'
                ORDER BY t.created_at DESC
                LIMIT %s
                """,
                (cap,),
            )
            rows = cur.fetchall() or []
    except Exception as exc:
        logger.info("list_support_tickets failed: %s", type(exc).__name__)
        raise SupportTicketUnavailable("unavailable") from exc
    return [
        {
            **row,
            "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
        }
        for row in rows
    ]
