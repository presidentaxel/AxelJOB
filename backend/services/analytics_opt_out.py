"""Opposition au suivi d'usage et à la mesure d'audience, enregistrée sur le compte (AXE-1539).

Base légale du suivi lié au compte : intérêt légitime, avec droit d'opposition.
Une ligne dans `analytics_opt_outs` = plus aucun événement pour ce compte.
"""

from __future__ import annotations

import logging
import re
import time

logger = logging.getLogger(__name__)

_USER_ID = re.compile(r"^[0-9a-fA-F-]{32,36}$")
# uid -> (opposé, expiration monotonic). Les autres workers voient le changement sous 5 min.
_CACHE: dict[str, tuple[bool, float]] = {}
_TTL_SEC = 300.0


class OptOutUnavailable(Exception):
    pass


def _valid(user_id: str | None) -> str | None:
    uid = (user_id or "").strip()
    return uid if _USER_ID.fullmatch(uid) else None


def _pool():
    from backend.supabase_pg import get_pool

    return get_pool()


def is_opted_out(user_id: str | None) -> bool:
    """True si ce compte s'est opposé. Erreur de lecture : on considère qu'il s'est opposé."""
    uid = _valid(user_id)
    if not uid:
        return False
    hit = _CACHE.get(uid)
    if hit and hit[1] > time.monotonic():
        return hit[0]
    pool = _pool()
    if not pool:
        return False
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute("SELECT 1 FROM public.analytics_opt_outs WHERE user_id = %s::uuid", (uid,))
            value = cur.fetchone() is not None
    except Exception as exc:
        # Table absente (migration pas encore appliquée) : personne n'a pu s'opposer.
        if "analytics_opt_outs" in str(exc) and "does not exist" in str(exc):
            return False
        logger.info("analytics opt-out read failed: %s", type(exc).__name__)
        return True
    _CACHE[uid] = (value, time.monotonic() + _TTL_SEC)
    return value


def set_opted_out(user_id: str, opt_out: bool) -> None:
    uid = _valid(user_id)
    pool = _pool()
    if not uid or not pool:
        raise OptOutUnavailable("unavailable")
    sql = (
        "INSERT INTO public.analytics_opt_outs (user_id) VALUES (%s::uuid) ON CONFLICT DO NOTHING"
        if opt_out
        else "DELETE FROM public.analytics_opt_outs WHERE user_id = %s::uuid"
    )
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute(sql, (uid,))
            conn.commit()
    except Exception as exc:
        logger.warning("analytics opt-out write failed: %s", type(exc).__name__)
        raise OptOutUnavailable("unavailable") from exc
    _CACHE[uid] = (opt_out, time.monotonic() + _TTL_SEC)
