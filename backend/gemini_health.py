"""Santé de l'IA, quel que soit le fournisseur (AXE-337, AXE-1581).

Par défaut, aucun appel payant : l'état vient des vrais appels passés par
``backend.llm`` (succès, erreurs, latence), regroupés par fournisseur et modèle.
Avec ``AI_HEALTH_PROBE=1``, une sonde envoie en plus un court « ping » à chaque
modèle configuré, au plus une fois par intervalle.

Une surcharge passagère (529/503) est distinguée d'une panne. Les clés API ne
sont jamais recopiées dans l'état ni dans l'alerte.
"""

from __future__ import annotations

import logging
import os
import re
import statistics
import threading
import time
from collections import deque
from collections.abc import Callable
from typing import Any

from backend.config import gemini_client

logger = logging.getLogger(__name__)

_KEY_RE = re.compile(r"AIza[0-9A-Za-z\-_]{8,}|sk-ant-[0-9A-Za-z\-_]{8,}")
# Une seule erreur de ce type suffit : elle ne passera pas toute seule.
_HARD_REASONS = frozenset({"billing_prepay", "auth", "quota", "model"})
# Erreurs passagères (réseau, surcharge) : panne après N échecs de suite.
FAILURES_BEFORE_DOWN = 3
_LABELS = {"anthropic": "Claude", "gemini": "Gemini"}
_KEY_NAMES = {"anthropic": "ANTHROPIC_API_KEY", "gemini": "GEMINI_API_KEY"}

_lock = threading.Lock()
_targets: dict[tuple[str, str], dict[str, Any]] = {}
_pending_alerts: deque[tuple[str, str]] = deque(maxlen=20)
_last_probe_at: float | None = None


def scrub_gemini_text(text: str) -> str:
    """Retire une clé Google ou Anthropic éventuelle et borne la longueur."""
    cleaned = _KEY_RE.sub("[redacted]", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:180]


def classify_gemini_error(exc: BaseException) -> str:
    """overloaded | billing_prepay | quota | auth | model | unknown (tous fournisseurs)."""
    text = scrub_gemini_text(str(exc)).lower()
    status = _status_code(exc)
    if status in (529, 503) or "overloaded" in text:
        return "overloaded"
    if any(word in text for word in ("prepay", "billing", "credit", "spend cap")):
        return "billing_prepay"
    if status == 429 or "resource_exhausted" in text or "quota" in text:
        return "quota"
    if (
        status in (401, 403)
        or "api key" in text
        or "unauthenticated" in text
        or "permission" in text
    ):
        return "auth"
    if status == 404 or ("model" in text and "not found" in text):
        return "model"
    return "unknown"


def gemini_failure_detail(exc: BaseException, message: str) -> dict[str, str]:
    """Corps HTTP : message utilisateur + reason, sans la clé."""
    return {"message": message, "reason": classify_gemini_error(exc)}


def record_ai_call(
    provider: str,
    model: str,
    *,
    error: BaseException | None = None,
    duration_ms: float | None = None,
    now: float | None = None,
) -> None:
    """Note le résultat d'un vrai appel IA (ou d'un ping de la sonde). Ne lève jamais."""
    moment = time.time() if now is None else now
    with _lock:
        t = _targets.setdefault((provider, model), _new_target())
        t["calls"] += 1
        t["checked_at"] = moment
        if duration_ms is not None:
            t["latencies"].append(float(duration_ms))
        if error is None:
            t.update(status="ok", reason="ok", detail="Dernier appel réussi.", streak=0)
            t["alerted"] = False
            return
        reason = classify_gemini_error(error)
        t["failures"] += 1
        t["streak"] += 1
        t["reason"] = reason
        t["detail"] = scrub_gemini_text(str(error)) or reason
        confirmed = reason in _HARD_REASONS or t["streak"] >= FAILURES_BEFORE_DOWN
        if reason == "overloaded":
            t["status"] = "overloaded" if confirmed else "degraded"
        else:
            t["status"] = "down" if confirmed else "degraded"
        if confirmed and not t["alerted"]:
            t["alerted"] = True
            _pending_alerts.append(_alert_text(provider, model, reason, t))


def take_ai_alerts() -> list[tuple[str, str]]:
    """(sujet, message) à envoyer une fois, au début de chaque incident confirmé."""
    with _lock:
        out = list(_pending_alerts)
        _pending_alerts.clear()
    return out


def ai_health_snapshot() -> dict[str, Any]:
    """État par modèle configuré, avec les usages qui l'emploient."""
    from backend import llm

    rows: dict[tuple[str, str], dict[str, Any]] = {}
    config_errors: list[str] = []
    for usage in llm.USAGES:
        if usage == "health":
            continue
        try:
            pair = llm.model_for(usage)
        except ValueError as exc:
            logger.warning("LLM_%s invalide : %s", usage.upper(), exc)
            # Message fixe : le texte de l'exception ne sort pas vers le client.
            config_errors.append(f"LLM_{usage.upper()} invalide (voir les journaux du backend).")
            continue
        rows.setdefault(pair, {"usages": []})["usages"].append(usage)

    enabled = _ai_features_enabled()
    with _lock:
        targets = []
        for (provider, model), row in rows.items():
            t = _targets.get((provider, model)) or _new_target()
            lat = sorted(t["latencies"])
            entry = {
                "provider": provider,
                "label": _LABELS.get(provider, provider),
                "model": model,
                "usages": row["usages"],
                "status": t["status"],
                "reason": t["reason"],
                "detail": t["detail"],
                "checked_at": t["checked_at"],
                "calls": t["calls"],
                "failures": t["failures"],
                "latency_ms_median": round(statistics.median(lat)) if lat else None,
            }
            if not enabled:
                entry.update(status="degraded", reason="disabled", detail="AI_FEATURES_ENABLED=0")
            elif not (os.environ.get(_KEY_NAMES.get(provider, "")) or "").strip():
                entry.update(
                    status="down",
                    reason="not_configured",
                    detail=f"{_KEY_NAMES.get(provider, 'clé')} absente",
                )
            targets.append(entry)

    order = ("down", "overloaded", "degraded", "ok", "unknown")
    statuses = [t["status"] for t in targets] + (["down"] if config_errors else [])
    status = next((s for s in order if s in statuses), "unknown")
    return {
        "status": status,
        "probe_enabled": probe_enabled(),
        "probe_interval_sec": _interval_sec(),
        "failures_before_down": FAILURES_BEFORE_DOWN,
        "targets": targets,
        "config_errors": config_errors,
    }


def probe_enabled() -> bool:
    return _truthy(os.environ.get("AI_HEALTH_PROBE"), default=False)


def probe_ai(
    *,
    force: bool = False,
    ping: Callable[[str, str], None] | None = None,
    now: float | None = None,
) -> None:
    """Ping payant de chaque modèle configuré, seulement si ``AI_HEALTH_PROBE=1``
    (ou ``force``), au plus une fois par intervalle. En pytest, jamais sans ``ping``."""
    global _last_probe_at
    if not force and not probe_enabled():
        return
    if ping is None and os.environ.get("PYTEST_CURRENT_TEST"):
        return
    if not _ai_features_enabled():
        return
    moment = time.time() if now is None else now
    with _lock:
        if not force and _last_probe_at is not None and moment - _last_probe_at < _interval_sec():
            return
        _last_probe_at = moment

    from backend import llm

    pairs = set()
    for usage in llm.USAGES:
        try:
            pairs.add(llm.model_for(usage))
        except ValueError:
            continue
    caller = ping or _default_ping
    for provider, model in sorted(pairs):
        if not (os.environ.get(_KEY_NAMES.get(provider, "")) or "").strip():
            continue
        start = time.perf_counter()
        try:
            caller(provider, model)
        except Exception as exc:
            record_ai_call(provider, model, error=exc, now=moment)
            continue
        record_ai_call(
            provider, model, duration_ms=(time.perf_counter() - start) * 1000, now=moment
        )


def reset_ai_health_for_tests() -> None:
    global _last_probe_at
    with _lock:
        _targets.clear()
        _pending_alerts.clear()
        _last_probe_at = None


def _new_target() -> dict[str, Any]:
    return {
        "status": "unknown",
        "reason": "unknown",
        "detail": "Pas encore d'appel IA sur ce worker.",
        "checked_at": None,
        "calls": 0,
        "failures": 0,
        "streak": 0,
        "alerted": False,
        "latencies": deque(maxlen=50),
    }


def _alert_text(provider: str, model: str, reason: str, t: dict[str, Any]) -> tuple[str, str]:
    label = _LABELS.get(provider, provider)
    if reason == "overloaded":
        subject = f"[AxeL Job] IA surchargée : {label}"
        nature = f"Surcharge ({t['streak']} échecs 529/503 de suite), en général passagère."
    else:
        subject = f"[AxeL Job] IA indisponible : {label}"
        nature = f"Panne ({reason}), {t['streak']} échec(s) de suite."
    return subject, f"{label} ({provider}:{model}) : {nature}\nDernière erreur : {t['detail']}"


def _truthy(raw: str | None, *, default: bool) -> bool:
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _ai_features_enabled() -> bool:
    return _truthy(os.environ.get("AI_FEATURES_ENABLED"), default=True)


def _interval_sec() -> float:
    raw = os.environ.get("AI_HEALTH_INTERVAL_SEC") or os.environ.get(
        "GEMINI_HEALTH_INTERVAL_SEC", "600"
    )
    try:
        return max(60.0, float(raw))
    except ValueError:
        return 600.0


def _status_code(exc: BaseException) -> int | None:
    for attr in ("status_code", "code"):
        value = getattr(exc, attr, None)
        if isinstance(value, int):
            return value
    return None


def _default_ping(provider: str, model: str) -> None:
    """Appel le plus court possible au modèle (quelques tokens)."""
    if provider == "anthropic":
        from backend import llm

        llm._anthropic_client().messages.create(
            model=model, max_tokens=16, messages=[{"role": "user", "content": "ping"}]
        )
        return
    from google.genai import types

    gemini_client(os.environ["GEMINI_API_KEY"]).models.generate_content(
        model=model,
        contents="ping",
        config=types.GenerateContentConfig(max_output_tokens=8, temperature=0),
    )
