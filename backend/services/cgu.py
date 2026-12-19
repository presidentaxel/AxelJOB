"""Version des CGU en vigueur et accord de chaque compte (AXE-1636).

CGU_VERSION est la seule source de la version : le front la reçoit de /api/account/cgu.
La monter redemande l'accord à tous les comptes. Elle doit rester égale à la date de
« Dernière mise à jour » de frontend/public/cgu.html et à la version que le déclencheur
d'inscription enregistre (tests/test_cgu_acceptances.py le vérifie).
"""

from __future__ import annotations

import logging
import re

logger = logging.getLogger(__name__)

CGU_VERSION = "2026-12-21"
# Résumé des changements montré à l'écran d'accord. Vide : texte générique + lien vers les CGU.
CGU_CHANGES: list[str] = [
    "Les CV, lettres et textes LinkedIn sont maintenant générés par les modèles d'IA "
    "d'Anthropic (Claude), à la place de Google Gemini.",
]

_USER_ID = re.compile(r"^[0-9a-fA-F-]{32,36}$")


class CguUnavailable(Exception):
    pass


def _valid(user_id: str | None) -> str | None:
    uid = (user_id or "").strip()
    return uid if _USER_ID.fullmatch(uid) else None


def _pool():
    from backend.supabase_pg import get_pool

    return get_pool()


def has_accepted_current(user_id: str | None) -> bool:
    """True si le compte a accepté la version en vigueur (ou une plus récente).

    Aucune ligne (compte créé avant l'enregistrement, AXE-1543) = en retard.
    Base illisible : on ne bloque pas l'app pour une panne, l'écran reviendra à la connexion suivante.
    """
    uid = _valid(user_id)
    pool = _pool()
    if not uid or not pool:
        return True
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            # Versions au format AAAA-MM-JJ : l'ordre des chaînes est celui des dates.
            cur.execute(
                "SELECT 1 FROM public.cgu_acceptances WHERE user_id = %s::uuid AND cgu_version >= %s LIMIT 1",
                (uid, CGU_VERSION),
            )
            return cur.fetchone() is not None
    except Exception as exc:
        logger.warning("cgu acceptance read failed: %s", type(exc).__name__)
        return True


def record_acceptance(user_id: str) -> None:
    """Enregistre l'accord à la version en vigueur, daté par la base (accepted_at = now())."""
    uid = _valid(user_id)
    pool = _pool()
    if not uid or not pool:
        raise CguUnavailable("unavailable")
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO public.cgu_acceptances (user_id, cgu_version) VALUES (%s::uuid, %s) "
                "ON CONFLICT (user_id, cgu_version) DO NOTHING",
                (uid, CGU_VERSION),
            )
            conn.commit()
    except Exception as exc:
        logger.warning("cgu acceptance write failed: %s", type(exc).__name__)
        raise CguUnavailable("unavailable") from exc
