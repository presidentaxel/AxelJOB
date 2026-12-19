"""AXE-337 / AXE-1581 : santé IA par fournisseur et modèle, alertes, coûts. Faux clients seulement."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from backend import gemini_health as gh
from backend import llm, monitoring_ops
from backend.gemini_health import (
    ai_health_snapshot,
    classify_gemini_error,
    gemini_failure_detail,
    probe_ai,
    record_ai_call,
    reset_ai_health_for_tests,
    scrub_gemini_text,
    take_ai_alerts,
)


class ApiError(Exception):
    def __init__(self, message: str, status_code: int) -> None:
        super().__init__(message)
        self.status_code = status_code


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    reset_ai_health_for_tests()
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-anthropic")
    for name in ("AI_FEATURES_ENABLED", "AI_HEALTH_PROBE", "ANTHROPIC_MONTHLY_LIMIT_USD"):
        monkeypatch.delenv(name, raising=False)
    for usage in llm.USAGES:
        monkeypatch.delenv(f"LLM_{usage.upper()}", raising=False)
    yield
    reset_ai_health_for_tests()


def _target(provider: str, model: str) -> dict:
    snap = ai_health_snapshot()
    return next(t for t in snap["targets"] if (t["provider"], t["model"]) == (provider, model))


def test_classify_overload_billing_quota_auth_model() -> None:
    assert classify_gemini_error(ApiError("Overloaded", 529)) == "overloaded"
    assert classify_gemini_error(ApiError("upstream", 503)) == "overloaded"
    assert classify_gemini_error(RuntimeError("Prepay billing required")) == "billing_prepay"
    assert classify_gemini_error(RuntimeError("credit balance is too low")) == "billing_prepay"
    assert classify_gemini_error(RuntimeError("429 RESOURCE_EXHAUSTED quota")) == "quota"
    assert classify_gemini_error(RuntimeError("API key not valid")) == "auth"
    assert classify_gemini_error(RuntimeError("404 models/gemini-x is not found")) == "model"
    assert classify_gemini_error(RuntimeError("connection reset")) == "unknown"


def test_scrub_removes_google_and_anthropic_keys() -> None:
    cleaned = scrub_gemini_text("key AIzaSyDUMMYKEY1234567890 and sk-ant-api03-DUMMYDUMMY12 retry")
    assert "AIza" not in cleaned and "sk-ant" not in cleaned
    assert cleaned.count("[redacted]") == 2


def test_failure_detail_has_reason_without_key() -> None:
    exc = RuntimeError("billing prepay AIzaSyDUMMYKEY1234567890")
    detail = gemini_failure_detail(exc, "Erreur Gemini lors de l'import.")
    assert detail["reason"] == "billing_prepay"
    assert detail["message"] == "Erreur Gemini lors de l'import."
    assert "AIza" not in str(detail)


def test_claude_outage_alerts_once_and_names_the_provider() -> None:
    record_ai_call("anthropic", "claude-haiku-5-5", duration_ms=420)
    for _ in range(gh.FAILURES_BEFORE_DOWN - 1):
        record_ai_call("anthropic", "claude-haiku-5-5", error=RuntimeError("connection reset"))
    assert take_ai_alerts() == []  # une erreur réseau isolée ne déclenche rien

    record_ai_call("anthropic", "claude-haiku-5-5", error=RuntimeError("connection reset"))
    alerts = take_ai_alerts()
    assert len(alerts) == 1
    subject, body = alerts[0]
    assert subject == "[AxeL Job] IA indisponible : Claude"
    assert "anthropic:claude-haiku-5-5" in body and "Panne" in body

    record_ai_call("anthropic", "claude-haiku-5-5", error=RuntimeError("connection reset"))
    assert take_ai_alerts() == []  # même incident : pas de deuxième e-mail

    record_ai_call("anthropic", "claude-haiku-5-5", duration_ms=380)
    record_ai_call("anthropic", "claude-haiku-5-5", error=RuntimeError("API key not valid"))
    assert len(take_ai_alerts()) == 1  # nouvel incident, erreur définitive : tout de suite


def test_overload_is_reported_as_overload_not_outage() -> None:
    for _ in range(gh.FAILURES_BEFORE_DOWN):
        record_ai_call("anthropic", "claude-sonnet-5-5", error=ApiError("Overloaded", 529))
    ((subject, body),) = take_ai_alerts()
    assert subject == "[AxeL Job] IA surchargée : Claude"
    assert "passagère" in body


def test_probe_makes_no_call_unless_enabled(monkeypatch) -> None:
    calls: list[tuple[str, str]] = []
    probe_ai(ping=lambda p, m: calls.append((p, m)))
    assert calls == []

    monkeypatch.setenv("AI_HEALTH_PROBE", "1")
    monkeypatch.setenv("LLM_ADAPT", "anthropic:claude-sonnet-5-5")
    probe_ai(ping=lambda p, m: calls.append((p, m)))
    assert ("anthropic", "claude-sonnet-5-5") in calls
    assert all(p == "anthropic" for p, _m in calls)
    assert len(calls) == len(set(calls))  # un ping par modèle, pas par usage

    calls.clear()
    probe_ai(ping=lambda p, m: calls.append((p, m)))
    assert calls == []  # intervalle pas écoulé


def test_probe_failure_feeds_the_same_alert(monkeypatch) -> None:
    monkeypatch.setenv("AI_HEALTH_PROBE", "1")
    monkeypatch.setenv("LLM_LINKEDIN", "anthropic:claude-haiku-5-5")

    def ping(provider: str, model: str) -> None:
        if provider == "anthropic":
            raise RuntimeError("credit balance is too low")

    probe_ai(force=True, ping=ping)
    assert _target("anthropic", "claude-haiku-5-5")["status"] == "down"
    assert take_ai_alerts()[0][0] == "[AxeL Job] IA indisponible : Claude"


def test_kill_switch_skips_the_probe(monkeypatch) -> None:
    monkeypatch.setenv("AI_FEATURES_ENABLED", "0")
    calls: list = []
    probe_ai(force=True, ping=lambda p, m: calls.append(p))
    assert calls == []
    assert ai_health_snapshot()["targets"][0]["reason"] == "disabled"


def test_snapshot_lists_configured_models_and_missing_key(monkeypatch) -> None:
    monkeypatch.setenv("LLM_LETTER", "anthropic:claude-opus-5-5")
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    claude = _target("anthropic", "claude-opus-5-5")
    assert claude["usages"] == ["letter"]
    assert claude["reason"] == "not_configured"
    assert ai_health_snapshot()["status"] == "down"

    monkeypatch.setenv("LLM_IMPORT", "gemini:gemini-2.5-flash-lite")  # fournisseur retiré
    assert ai_health_snapshot()["config_errors"]


def test_llm_call_records_latency_and_simulated_claude_outage(monkeypatch) -> None:
    """Fait quand : une panne simulée de Claude, via le vrai chemin llm, déclenche l'alerte."""
    monkeypatch.setenv("LLM_LINKEDIN", "anthropic:claude-haiku-5-5")
    monkeypatch.setattr(llm, "ensure_budget", lambda _uid: None)
    monkeypatch.setattr("backend.db.record_gemini_usage", lambda *a, **k: None)
    usage = SimpleNamespace(
        input_tokens=10, output_tokens=5, cache_creation_input_tokens=0, cache_read_input_tokens=0
    )
    ok = SimpleNamespace(
        content=[SimpleNamespace(type="text", text="ok")], usage=usage, stop_reason="end_turn"
    )
    state = {"exc": None}

    def create(**_params):
        if state["exc"]:
            raise state["exc"]
        return ok

    fake = SimpleNamespace(messages=SimpleNamespace(create=create))
    monkeypatch.setattr(llm, "_anthropic_client", lambda: fake)

    assert llm.generate_text("linkedin", "texte") == "ok"
    claude = _target("anthropic", "claude-haiku-5-5")
    assert claude["status"] == "ok" and claude["latency_ms_median"] is not None

    state["exc"] = ApiError("Internal server error", 500)
    for _ in range(gh.FAILURES_BEFORE_DOWN):
        with pytest.raises(llm.LLMError):
            llm.generate_text("linkedin", "texte")

    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(monitoring_ops, "_send_alert_email", lambda s, b: sent.append((s, b)))
    monkeypatch.setattr(monitoring_ops, "_alert_can_send", lambda _key: True)
    monitoring_ops._dispatch_ai_alerts()
    assert sent and sent[0][0] == "[AxeL Job] IA indisponible : Claude"
    assert _target("anthropic", "claude-haiku-5-5")["failures"] == gh.FAILURES_BEFORE_DOWN


def test_costs_by_model_and_anthropic_remaining(monkeypatch) -> None:
    rows = [
        {"provider": "anthropic", "model": "claude-sonnet-5-5", "calls": 3, "cost_usd": 12.5},
        {"provider": "anthropic", "model": "claude-haiku-5-5", "calls": 9, "cost_usd": 0.5},
        # Lignes d'avant le retrait de Gemini (AXE-1583), encore dans le mois.
        {"provider": "gemini", "model": None, "calls": 40, "cost_usd": 2.0},
    ]
    monkeypatch.setattr(monitoring_ops, "USE_SUPABASE_PG", True)
    monkeypatch.setattr("backend.supabase_pg.ai_cost_by_model_this_month", lambda: rows)
    monkeypatch.setenv("ANTHROPIC_MONTHLY_LIMIT_USD", "100")
    costs = monitoring_ops._ai_costs_for_snapshot()
    assert costs["rows"] == rows
    assert costs["anthropic"] == {"limit_usd": 100.0, "spent_usd": 13.0, "remaining_usd": 87.0}

    monkeypatch.delenv("ANTHROPIC_MONTHLY_LIMIT_USD")
    assert monitoring_ops._ai_costs_for_snapshot()["anthropic"]["remaining_usd"] is None


def test_admin_snapshot_exposes_ai_health() -> None:
    record_ai_call("anthropic", llm.model_for("adapt")[1], duration_ms=900)
    snap = monitoring_ops.get_admin_snapshot()
    assert snap["ai_health"]["status"] == "ok"
    assert "ai_costs" in snap
