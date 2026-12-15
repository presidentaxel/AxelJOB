"""Purges selon les durées de conservation (AXE-1541).

- `events` : 13 mois
- `gemini_usage_log` : 13 mois
- journaux JSONL `logs/cv_bot_*.jsonl` : 6 mois

Même requête que la purge de `user_sign_ins` (12 mois, faite à chaque connexion),
mais lancée une fois par jour par la boucle de fond du monitoring, et par lots :
ces tables reçoivent beaucoup de lignes.
"""

from __future__ import annotations

import logging
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

logger = logging.getLogger(__name__)

# Noms fixes : jamais d'entrée utilisateur dans le SQL.
TABLE_RETENTION_MONTHS = {"events": 13, "gemini_usage_log": 13}
JSONL_RETENTION_DAYS = 183  # 6 mois
BATCH_SIZE = 5000

# Requêtes écrites en toutes lettres (aucun SQL construit, Bandit B608).
# Une par table de TABLE_RETENTION_MONTHS, avec la même durée.
_PURGE_SQL = {
    "events": (
        "DELETE FROM public.events WHERE id IN (SELECT id FROM public.events"
        " WHERE created_at < now() - interval '13 months' LIMIT %s)"
    ),
    "gemini_usage_log": (
        "DELETE FROM public.gemini_usage_log WHERE id IN (SELECT id FROM public.gemini_usage_log"
        " WHERE created_at < now() - interval '13 months' LIMIT %s)"
    ),
}
_INTERVAL_SEC = 24 * 3600

_last_run: float | None = None


def purge_table(pool, table: str, batch_size: int = BATCH_SIZE) -> int:
    """Supprime par lots les lignes hors durée de conservation. Renvoie le nombre supprimé."""
    sql = _PURGE_SQL[table]
    total = 0
    while True:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute(sql, (batch_size,))
            deleted = cur.rowcount or 0
            conn.commit()
        total += deleted
        if deleted < batch_size:
            return total


def purge_jsonl_files(logs_dir: Path, *, today: date | None = None) -> int:
    """Supprime les fichiers cv_bot_AAAA-MM-JJ.jsonl de plus de 6 mois (date lue dans le nom)."""
    if not logs_dir.is_dir():
        return 0
    limit = (today or datetime.now(timezone.utc).date()) - timedelta(days=JSONL_RETENTION_DAYS)
    removed = 0
    for path in logs_dir.glob("cv_bot_*.jsonl"):
        try:
            day = date.fromisoformat(path.stem.removeprefix("cv_bot_"))
        except ValueError:
            continue
        if day < limit:
            path.unlink(missing_ok=True)
            removed += 1
    return removed


def run_retention_purges() -> dict[str, int]:
    from backend.event_log import LOGS_DIR
    from backend.supabase_pg import get_pool

    done: dict[str, int] = {}
    try:
        done["jsonl_files"] = purge_jsonl_files(LOGS_DIR)
    except OSError as exc:
        logger.warning("purge JSONL échouée: %s", exc)
    pool = get_pool()
    if pool:
        for table in TABLE_RETENTION_MONTHS:
            try:
                done[table] = purge_table(pool, table)
            except Exception as exc:
                logger.warning("purge %s échouée: %s", table, type(exc).__name__)
    logger.info("purges de conservation: %s", done)
    return done


def run_retention_purges_if_due(now: float | None = None) -> bool:
    """Lance les purges au plus une fois par 24 h et par processus."""
    global _last_run
    moment = time.monotonic() if now is None else now
    if _last_run is not None and moment - _last_run < _INTERVAL_SEC:
        return False
    _last_run = moment
    run_retention_purges()
    return True
