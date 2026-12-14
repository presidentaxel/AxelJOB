"""Parcours clients pour l'admin (AXE-1401).

Lit `events`, `auth.users` et `user_plans`. Aucun e-mail ni nom n'est renvoyé.
`events.user_id` porte `sha256(uuid)[:16]` (voir `event_log._anon_user_id`) :
le même hash est recalculé en SQL pour relier un compte à ses événements.
Depuis AXE-1539, `page_view` et `page_engagement` (mesure d'audience) ne sont plus
liés au compte : la provenance arrive par `first_touch_attribution`.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from statistics import median

from backend.services.account_activity import as_utc
from backend.services.account_activity_store import (
    AccountActivityUnavailable,
    _pool,
    _validate_user_id,
)

logger = logging.getLogger(__name__)

# Étapes de l'entonnoir, dans l'ordre. La clé est la colonne `<clé>_at` du SQL.
STEPS = (
    ("created", "Compte créé"),
    ("cv", "CV en place"),
    ("adapt", "1re adaptation"),
    ("download", "CV téléchargé"),
    ("return", "Revenu un autre jour"),
    ("pro", "Passé Pro"),
)

ALLOWED_DAYS = (7, 30, 90, 0)
DIRECT = "Direct ou inconnu"

# Retours de connexion OAuth et nos propres domaines : pas une source d'acquisition.
_NOISE_HOSTS = {"accounts.google.com", "localhost", "127.0.0.1"}
_OWN_SUFFIX = "axelproject.fr"
_SOURCE_LABELS = {
    "chatgpt.com": "ChatGPT",
    "chat.openai.com": "ChatGPT",
    "perplexity.ai": "Perplexity",
    "google.com": "Google",
    "bing.com": "Bing",
    "linkedin.com": "LinkedIn",
    "lnkd.in": "LinkedIn",
    "instagram.com": "Instagram",
    "facebook.com": "Facebook",
    "claude.ai": "Claude",
    "gemini.google.com": "Gemini",
}


def source_label(raw: str | None) -> str | None:
    """Nom lisible d'une source, ou None si c'est du bruit (OAuth, nos domaines)."""
    value = (raw or "").strip().lower()
    if (
        not value
        or value in _NOISE_HOSTS
        or value.startswith("accounts.google.")
        or value.endswith(_OWN_SUFFIX)
    ):
        return None
    if value in _SOURCE_LABELS:
        return _SOURCE_LABELS[value]
    for prefix in ("www.", "l.", "m.", "lm."):
        if value.startswith(prefix):
            value = value[len(prefix) :]
            break
    return _SOURCE_LABELS.get(value, value)


def first_source(values: list | None) -> str:
    """Premier contact utile, en sautant les retours OAuth et nos propres domaines."""
    for raw in values or []:
        label = source_label(raw)
        if label:
            return label
    return DIRECT


_ACCOUNTS_SQL = """
    WITH acc AS (
      SELECT
        u.id::text AS user_id,
        u.created_at,
        left(encode(sha256(u.id::text::bytea), 'hex'), 16) AS anon,
        COALESCE(u.raw_app_meta_data->>'provider', 'email') AS provider,
        COALESCE(p.plan, 'free') AS plan,
        p.updated_at AS plan_updated_at
      FROM auth.users u
      LEFT JOIN public.user_plans p ON p.user_id = u.id::text
      WHERE (%(days)s = 0 OR u.created_at >= now() - make_interval(days => %(days)s))
        AND (%(user_id)s::text IS NULL OR u.id = %(user_id)s::uuid)
    )
    SELECT
      acc.user_id,
      acc.created_at,
      acc.provider,
      acc.plan,
      acc.plan_updated_at,
      min(e.created_at) FILTER (
        WHERE e.event_type IN ('cv_import', 'profile_saved', 'onboarding_completed')
      ) AS cv_at,
      min(e.created_at) FILTER (WHERE e.event_type = 'adaptation_completed') AS adapt_at,
      min(e.created_at) FILTER (
        WHERE e.event_type IN ('pdf_generated', 'base_cv_pdf_downloaded', 'export_dossier')
      ) AS download_at,
      min(e.created_at) FILTER (
        WHERE e.created_at >= acc.created_at + interval '1 day'
      ) AS return_at,
      max(e.created_at) AS last_at,
      count(e.id) AS n_events,
      count(DISTINCT e.session_id) AS n_sessions,
      count(e.id) FILTER (WHERE e.event_type = 'adaptation_completed') AS n_adaptations,
      count(e.id) FILTER (WHERE e.event_type = 'pdf_generated') AS n_downloads,
      array_agg(
        COALESCE(
          NULLIF(e.context->'attribution'->>'source', ''),
          NULLIF(e.context->'attribution'->>'ref_host', '')
        ) ORDER BY e.created_at
      ) FILTER (WHERE e.context ? 'attribution') AS sources
    FROM acc
    LEFT JOIN public.events e ON e.user_id = acc.anon
    GROUP BY acc.user_id, acc.created_at, acc.provider, acc.plan, acc.plan_updated_at
    ORDER BY acc.created_at DESC
    LIMIT 1000
"""

_EVENTS_SQL = """
    SELECT created_at, event_type, session_id, context
    FROM public.events
    WHERE user_id = left(encode(sha256(%s::text::bytea), 'hex'), 16)
    ORDER BY created_at
    LIMIT 2000
"""


def _iso(value) -> str | None:
    moment = as_utc(value)
    return moment.isoformat() if moment else None


def account_from_row(row: dict) -> dict:
    """Une ligne SQL devient un compte : dates des étapes et dernière étape atteinte."""
    created = as_utc(row.get("created_at"))
    pro_at = row.get("plan_updated_at") if row.get("plan") == "pro" else None
    steps = {
        "created": created,
        "cv": as_utc(row.get("cv_at")),
        "adapt": as_utc(row.get("adapt_at")),
        "download": as_utc(row.get("download_at")),
        "return": as_utc(row.get("return_at")),
        "pro": as_utc(pro_at) if pro_at else None,
    }
    reached = [key for key, _ in STEPS if steps[key]]
    return {
        "user_id": row.get("user_id"),
        "created_at": _iso(created),
        "provider": row.get("provider") or "email",
        "plan": row.get("plan") or "free",
        "source": first_source(row.get("sources")),
        "last_at": _iso(row.get("last_at")),
        "n_events": int(row.get("n_events") or 0),
        "n_sessions": int(row.get("n_sessions") or 0),
        "n_adaptations": int(row.get("n_adaptations") or 0),
        "n_downloads": int(row.get("n_downloads") or 0),
        "steps": {key: _iso(value) for key, value in steps.items()},
        "stage": reached[-1] if reached else "created",
    }


def summarize(accounts: list[dict]) -> dict:
    """Entonnoir, sources et délai médian vers la 1re adaptation."""
    total = len(accounts)
    funnel = []
    for key, label in STEPS:
        count = sum(1 for a in accounts if a["steps"].get(key))
        funnel.append(
            {"key": key, "label": label, "count": count, "rate": (count / total) if total else 0}
        )

    by_source: dict[str, dict] = {}
    for a in accounts:
        bucket = by_source.setdefault(
            a["source"], {"source": a["source"], "count": 0, "adapted": 0}
        )
        bucket["count"] += 1
        if a["steps"].get("adapt"):
            bucket["adapted"] += 1
    sources = sorted(by_source.values(), key=lambda s: (-s["count"], s["source"]))

    minutes = []
    for a in accounts:
        start, end = a["steps"].get("created"), a["steps"].get("adapt")
        if start and end:
            delta = datetime.fromisoformat(end) - datetime.fromisoformat(start)
            minutes.append(max(delta.total_seconds() / 60, 0))

    return {
        "total": total,
        "funnel": funnel,
        "sources": sources,
        "median_minutes_to_adapt": round(median(minutes), 1) if minutes else None,
    }


def _fetch_accounts(days: int, user_id: str | None) -> list[dict]:
    pool = _pool()
    try:
        from psycopg.rows import dict_row

        with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(_ACCOUNTS_SQL, {"days": days, "user_id": user_id})
            return [account_from_row(r) for r in cur.fetchall() or []]
    except AccountActivityUnavailable:
        raise
    except Exception as exc:
        logger.info("customer_journey accounts failed: %s", type(exc).__name__)
        raise AccountActivityUnavailable("unavailable") from exc


def journeys_overview(days: int) -> dict:
    """Vue globale : comptes créés sur `days` jours (0 = depuis le début)."""
    if days not in ALLOWED_DAYS:
        raise ValueError("période invalide")
    accounts = _fetch_accounts(days, None)
    return {
        "days": days,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        **summarize(accounts),
        "accounts": accounts,
    }


def journey_for_user(user_id: str) -> dict | None:
    """Vue d'un compte : étapes et événements, du plus ancien au plus récent."""
    uid = _validate_user_id(user_id)
    accounts = _fetch_accounts(0, uid)
    if not accounts:
        return None
    pool = _pool()
    try:
        with pool.connection() as conn, conn.cursor() as cur:
            cur.execute(_EVENTS_SQL, (uid,))
            rows = cur.fetchall() or []
    except Exception as exc:
        logger.info("customer_journey events failed: %s", type(exc).__name__)
        raise AccountActivityUnavailable("unavailable") from exc
    events = [
        {
            "at": _iso(created_at),
            "type": event_type,
            "session_id": session_id,
            "context": context if isinstance(context, dict) else {},
        }
        for created_at, event_type, session_id, context in rows
    ]
    return {"account": accounts[0], "events": events}
