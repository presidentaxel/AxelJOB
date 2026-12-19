"""AXE-1576 : client IA commun, réglage fournisseur:modèle par usage, faux clients seulement."""

from __future__ import annotations

from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from backend import llm, main
from backend.db import _row_cost_usd
from backend.sentry_business import classify_gemini_exc


class FakeAnthropic:
    def __init__(self, response=None, exc: Exception | None = None) -> None:
        self.calls: list[dict] = []
        self._response = response or _claude_response("Texte adapté")
        self._exc = exc
        self.messages = SimpleNamespace(create=self._create)
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    def _create(self, **params):
        self.calls.append(params)
        if self._exc:
            raise self._exc
        return self._response


def _claude_response(text: str, stop_reason: str = "end_turn"):
    usage = SimpleNamespace(
        input_tokens=1000,
        output_tokens=500,
        cache_creation_input_tokens=0,
        cache_read_input_tokens=0,
    )
    return SimpleNamespace(
        content=[SimpleNamespace(type="text", text=text)], usage=usage, stop_reason=stop_reason
    )


@pytest.fixture
def recorded(monkeypatch):
    """Budget toujours OK, usage capturé au lieu d'aller en base."""
    rows: list[dict] = []
    monkeypatch.setattr(llm, "ensure_budget", lambda _uid: None)
    monkeypatch.setattr(
        "backend.db.record_gemini_usage",
        lambda uid, op, inp, out, **kw: rows.append({"uid": uid, "op": op, "inp": inp, **kw}),
    )
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-anthropic")
    for usage in llm.USAGES:
        monkeypatch.delenv(f"LLM_{usage.upper()}", raising=False)
    return rows


@pytest.fixture
def fake_anthropic(monkeypatch):
    fake = FakeAnthropic()
    monkeypatch.setattr(llm, "_anthropic_client", lambda: fake)
    return fake


def _api_error(cls, status: int, message: str) -> Exception:
    req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    return cls(message, response=httpx2.Response(status, request=req), body=None)


# --- Réglage par usage ---


def test_defaults_are_claude(monkeypatch) -> None:
    for usage in llm.USAGES:
        monkeypatch.delenv(f"LLM_{usage.upper()}", raising=False)
    sonnet = {"adapt", "select_a4", "letter", "import_fallback", "vision_fallback"}
    for usage in llm.USAGES:
        model = "claude-sonnet-5-5" if usage in sonnet else "claude-haiku-5-5"
        assert llm.model_for(usage) == ("anthropic", model)


@pytest.mark.parametrize("model", ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"])
def test_any_claude_model_per_usage(monkeypatch, model) -> None:
    monkeypatch.setenv("LLM_ADAPT", f" Anthropic : {model} ")
    assert llm.model_for("adapt") == ("anthropic", model)


@pytest.mark.parametrize(
    "raw", ["claude-haiku-5-5", "openai:gpt", "anthropic:", "gemini:gemini-2.5-flash-lite"]
)
def test_bad_setting_is_refused(monkeypatch, raw) -> None:
    monkeypatch.setenv("LLM_LINKEDIN", raw)
    with pytest.raises(ValueError, match="LLM_LINKEDIN"):
        llm.model_for("linkedin")


def test_unknown_usage_is_refused() -> None:
    with pytest.raises(ValueError):
        llm.model_for("linkdin")


# --- Coût au tarif de chaque modèle ---


def test_cost_per_model() -> None:
    m = 1_000_000
    assert llm.cost_usd("claude-haiku-5-5", m // 10, m) == pytest.approx(0.51)
    assert llm.cost_usd("claude-haiku-5-5", 200_000, 0) == pytest.approx(0.10)
    assert llm.cost_usd("claude-sonnet-5-5", m, m) == pytest.approx(12.0)
    assert llm.cost_usd("claude-opus-5-5", m, m) == pytest.approx(24.0)
    assert llm.cost_usd("claude-inconnu", m, m) == pytest.approx(24.0)


def test_budget_reads_cost_or_legacy_tokens() -> None:
    assert _row_cost_usd({"total_cost_usd": "3.5"}, 1, 1) == 3.5
    # Agrégat écrit avant la migration : coût recalculé au tarif Gemini.
    assert _row_cost_usd({}, 1_000_000, 1_000_000) == pytest.approx(0.50)


# --- Claude ---


def test_claude_request_never_sends_sampling(recorded, fake_anthropic, monkeypatch) -> None:
    monkeypatch.setenv("LLM_LINKEDIN", "anthropic:claude-haiku-5-5")
    out = llm.generate_text("linkedin", "Bonjour", system="Consigne")
    assert out == "Texte adapté"
    params = fake_anthropic.calls[0]
    assert not {"temperature", "top_p", "top_k"} & params.keys()
    assert params["inference_geo"] == "global"
    assert params["model"] == "claude-haiku-5-5"
    assert params["system"] == "Consigne"
    assert "fallbacks" not in params  # Haiku n'a pas de repli serveur
    assert recorded == [
        {
            "uid": None,
            "op": "linkedin",
            "inp": 1000,
            "provider": "anthropic",
            "model": "claude-haiku-5-5",
            "cost_usd": pytest.approx(llm.cost_usd("claude-haiku-5-5", 1000, 500)),
        }
    ]


def test_claude_json_schema_and_attachments(recorded, fake_anthropic, monkeypatch) -> None:
    monkeypatch.setenv("LLM_IMPORT", "anthropic:claude-sonnet-5-5")
    fake_anthropic._response = _claude_response('{"nom": "Fictif"}')
    schema = {"type": "object", "properties": {"nom": {"type": "string"}}}
    files = [llm.Attachment(b"%PDF", "application/pdf"), llm.Attachment(b"\xff", "image/jpeg")]
    out = llm.generate_json("import", "Lis", schema=schema, attachments=files, user_id="u1")
    assert out == {"nom": "Fictif"}
    params = fake_anthropic.calls[0]
    assert params["output_config"] == {"format": {"type": "json_schema", "schema": schema}}
    assert params["fallbacks"] == "default"
    content = params["messages"][0]["content"]
    assert [b["type"] for b in content] == ["document", "image", "text"]
    assert content[0]["source"]["media_type"] == "application/pdf"


def test_claude_refusal_is_counted_then_raised(recorded, fake_anthropic, monkeypatch) -> None:
    monkeypatch.setenv("LLM_LETTER", "anthropic:claude-opus-5-5")
    fake_anthropic._response = _claude_response("", stop_reason="refusal")
    with pytest.raises(llm.LLMError) as err:
        llm.generate_text("letter", "x")
    assert err.value.kind == "gemini_empty"
    assert recorded and recorded[0]["model"] == "claude-opus-5-5"


@pytest.mark.parametrize(
    ("exc", "kind"),
    [
        (_api_error(anthropic.APIStatusError, 529, "Overloaded"), "llm_overloaded"),
        (_api_error(anthropic.RateLimitError, 429, "rate limit"), "llm_rate_limited"),
        (
            _api_error(anthropic.BadRequestError, 400, "prompt is too long: 2000000 tokens"),
            "llm_context_too_long",
        ),
        (_api_error(anthropic.BadRequestError, 400, "invalid"), "gemini_api_error"),
    ],
)
def test_claude_errors_are_classified(recorded, monkeypatch, exc, kind) -> None:
    monkeypatch.setenv("LLM_ADAPT", "anthropic:claude-sonnet-5-5")
    monkeypatch.setattr(llm, "_anthropic_client", lambda: FakeAnthropic(exc=exc))
    with pytest.raises(llm.LLMError) as err:
        llm.generate_text("adapt", "x")
    assert (err.value.kind, err.value.provider) == (kind, "anthropic")
    assert classify_gemini_exc(err.value) == kind
    assert recorded == []


def test_missing_key_fails_before_budget(monkeypatch) -> None:
    monkeypatch.setenv("LLM_LINKEDIN", "anthropic:claude-haiku-5-5")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(llm, "ensure_budget", lambda _uid: pytest.fail("budget lu"))
    with pytest.raises(llm.LLMError, match="ANTHROPIC_API_KEY"):
        llm.generate_text("linkedin", "x")


# --- Usage LinkedIn ---


@pytest.mark.parametrize("setting", [None, "anthropic:claude-sonnet-5-5"])
def test_linkedin_goes_through_the_client(recorded, fake_anthropic, monkeypatch, setting) -> None:
    if setting:
        monkeypatch.setenv("LLM_LINKEDIN", setting)
    monkeypatch.setattr(main, "ensure_budget", lambda _uid: None)
    monkeypatch.setattr(main, "save_cv_base", lambda cv, uid: None)
    changes = [{"field": "resume", "linkedin_value": "Passionné·e de data 🚀"}]
    cv = main._apply_linkedin_changes_with_ai({}, changes, "u1")
    assert cv["resume"] == "Texte adapté"
    assert len(fake_anthropic.calls) == 1
    assert fake_anthropic.calls[0]["model"] == (setting or ":claude-haiku-5-5").split(":")[1]
    assert recorded[0]["op"] == "linkedin"
    assert recorded[0]["provider"] == "anthropic"


def test_linkedin_keeps_text_when_ai_fails(recorded, monkeypatch) -> None:
    monkeypatch.setattr(llm, "_anthropic_client", lambda: FakeAnthropic(exc=RuntimeError("down")))
    monkeypatch.setattr(main, "ensure_budget", lambda _uid: None)
    monkeypatch.setattr(main, "save_cv_base", lambda cv, uid: None)
    changes = [{"field": "titre_professionnel", "linkedin_value": "Data analyst"}]
    cv = main._apply_linkedin_changes_with_ai({}, changes, "u1")
    assert cv["titre_professionnel"] == "Data analyst"
