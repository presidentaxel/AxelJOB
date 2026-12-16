"""AXE-1578 : adaptation de CV et sélection A4 par le client commun, sur Gemini et sur Claude.

Faux clients seulement : aucun appel réseau.
"""

from __future__ import annotations

import json
from types import SimpleNamespace

import anthropic
import httpx2
import pytest

from backend import config, llm
from backend.gemini_usage import GeminiQuotaExceeded
from backend.services import adapter
from backend.services.cv_select_a4 import apply_selection_to_cv, select_a4_schema

CLAUDE = "anthropic:claude-sonnet-5-5"
PROVIDERS = [None, CLAUDE]  # None = pas de LLM_<USAGE> : Gemini, comme en production

CV = {
    "prenom": "Camille",
    "nom": "Exemple",
    "titre_professionnel": "Chargée de projet",
    "resume": "Chargée de projet avec cinq ans d'expérience.",
    "experiences": [
        {
            "id": "exp_1",
            "poste": "Chargée de projet",
            "entreprise": "Société Démo",
            "contexte": "Agence fictive de 30 personnes",
            "bullet_points": [f"Puce {k}" for k in range(1, 8)],
        },
        {"id": "exp_2", "poste": "Assistante", "entreprise": "Démo 2", "bullet_points": ["A"]},
    ],
}
OFFRE = {"titre": "Chef de projet (H/F)", "entreprise": "Entreprise Démo", "mots_cles_extraits": []}
TWEAKS = {
    "resume": "Résumé **adapté**, passionné de gestion.",
    "experiences": [{"id": "exp_1", "bullet_points": [f"Réécrite {k}" for k in range(1, 8)]}],
    "mots_cles_cache": "projet planning",
    "poste_offre": "Chef de projet (H/F)",
}


class Fakes:
    """Faux clients Claude et Gemini : même réponse texte, appels enregistrés."""

    def __init__(self) -> None:
        self.text = "{}"
        self.exc: Exception | None = None
        self.claude: list[dict] = []
        self.gemini: list[dict] = []
        self.anthropic = SimpleNamespace(
            messages=SimpleNamespace(create=self._claude),
            beta=SimpleNamespace(messages=SimpleNamespace(create=self._claude)),
        )
        self.genai = SimpleNamespace(models=SimpleNamespace(generate_content=self._gemini))

    def reply(self, payload) -> None:
        self.text = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)

    def _claude(self, **params):
        self.claude.append(params)
        if self.exc:
            raise self.exc
        usage = SimpleNamespace(
            input_tokens=100,
            output_tokens=50,
            cache_creation_input_tokens=0,
            cache_read_input_tokens=0,
        )
        return SimpleNamespace(
            content=[SimpleNamespace(type="text", text=self.text)],
            usage=usage,
            stop_reason="end_turn",
        )

    def _gemini(self, **kwargs):
        self.gemini.append(kwargs)
        if self.exc:
            raise self.exc
        usage = SimpleNamespace(prompt_token_count=100, candidates_token_count=50)
        return SimpleNamespace(text=self.text, usage_metadata=usage)

    def calls(self, setting) -> list[dict]:
        return self.claude if setting else self.gemini

    def system_and_prompt(self, setting, i: int = 0) -> str:
        if setting:
            call = self.claude[i]
            return call["system"] + "\n" + call["messages"][0]["content"][-1]["text"]
        call = self.gemini[i]
        return f"{call['config'].system_instruction}\n{call['contents']}"


@pytest.fixture
def ai(monkeypatch):
    fakes = Fakes()
    rows: list[dict] = []
    fakes.recorded = rows
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-anthropic")
    for usage in llm.USAGES:
        monkeypatch.delenv(f"LLM_{usage.upper()}", raising=False)
    monkeypatch.setattr(llm, "ensure_budget", lambda _uid: None)
    monkeypatch.setattr(
        "backend.db.record_gemini_usage",
        lambda uid, op, inp, out, **kw: rows.append({"op": op, **kw}),
    )
    monkeypatch.setattr(llm, "_anthropic_client", lambda: fakes.anthropic)
    monkeypatch.setattr(config, "gemini_client", lambda _key: fakes.genai)
    captured: list[dict] = []
    fakes.sentry = captured
    monkeypatch.setattr(
        "backend.sentry_business.capture_business_event",
        lambda flow, message, **kw: captured.append({"flow": flow, **kw}),
    )
    return fakes


def _use(monkeypatch, usage: str, setting) -> None:
    if setting:
        monkeypatch.setenv(f"LLM_{usage.upper()}", setting)


def _check_schema(node) -> None:
    """Ce que les sorties structurées de Claude acceptent : objets fermés, pas de bornes."""
    if isinstance(node, dict):
        assert not {"minimum", "maximum", "minItems", "maxItems", "minLength"} & node.keys()
        if node.get("type") == "object":
            assert node["additionalProperties"] is False
            assert set(node["required"]) <= set(node["properties"])
        for value in node.values():
            _check_schema(value)
    elif isinstance(node, list):
        for value in node:
            _check_schema(value)


@pytest.mark.parametrize(
    "schema",
    [
        adapter.ADAPT_SCHEMA,
        adapter.REFINE_SCHEMA,
        adapter.LOCALIZE_SCHEMA,
        adapter.PLAN_SCHEMA,
        adapter.OFFRE_INFOS_SCHEMA,
        *adapter.STEP_SCHEMAS.values(),
        select_a4_schema(CV),
        select_a4_schema({}),
    ],
)
def test_schemas_fit_structured_outputs(schema) -> None:
    _check_schema(schema)


# --- Adaptation complète ---


@pytest.mark.parametrize("setting", PROVIDERS)
def test_adapter_cv_same_guardrails_on_both_providers(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply(TWEAKS)
    tweaks = adapter.adapter_cv(CV, OFFRE, user_id="u1")
    sent = ai.system_and_prompt(setting)
    # Mêmes consignes : rien inventer, 5 points au plus, contexte fourni à l'IA.
    assert "inventer une expérience" in sent
    assert "Rends au plus 5 bullet points" in sent
    assert "Agence fictive de 30 personnes" in sent
    # Sortie : 5 points au plus, texte nettoyé, expérience absente gardée telle quelle.
    assert tweaks["experiences"] == [
        {"id": "exp_1", "bullet_points": [f"Réécrite {k}" for k in range(1, 6)]},
        {"id": "exp_2", "bullet_points": ["A"]},
    ]
    assert "**" not in tweaks["resume"] and "passionné" not in tweaks["resume"]
    # Contexte conservé : l'adaptation ne touche que les points.
    merged = adapter.apply_tweaks_to_cv(CV, tweaks)
    assert merged["experiences"][0]["contexte"] == "Agence fictive de 30 personnes"
    assert merged["titre_professionnel"] == "Chef de projet"
    assert len(ai.calls(setting)) == 1
    assert ai.recorded[0]["provider"] == ("anthropic" if setting else "gemini")


def test_claude_gets_the_schema_and_system_prompt(ai, monkeypatch) -> None:
    _use(monkeypatch, "adapt", CLAUDE)
    ai.reply(TWEAKS)
    adapter.adapter_cv(CV, OFFRE)
    params = ai.claude[0]
    assert params["output_config"]["format"]["schema"] == adapter.ADAPT_SCHEMA
    assert params["system"] == adapter.SYSTEM_PROMPT
    assert params["model"] == "claude-sonnet-5-5"
    assert ai.gemini == []


def test_gemini_keeps_temperature_and_answers_in_json(ai) -> None:
    ai.reply(TWEAKS)
    adapter.adapter_cv(CV, OFFRE)
    cfg = ai.gemini[0]["config"]
    assert (cfg.temperature, cfg.response_mime_type) == (0.2, "application/json")
    assert ai.gemini[0]["model"] == config.GEMINI_MODEL_DEFAULT
    assert ai.claude == []


@pytest.mark.parametrize("setting", PROVIDERS)
def test_unparseable_answer_is_retried_then_reported(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply("pas du JSON")
    with pytest.raises(llm.LLMError) as err:
        adapter.adapter_cv(CV, OFFRE)
    assert err.value.kind == "gemini_unparseable"
    assert len(ai.calls(setting)) == 2
    assert "n'était pas un JSON valide" in ai.system_and_prompt(setting, 1)
    assert [e["kind"] for e in ai.sentry] == ["gemini_unparseable"]


def _overloaded(setting) -> Exception:
    if setting:
        req = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
        return anthropic.APIStatusError(
            "Overloaded", response=httpx2.Response(529, request=req), body=None
        )
    from google.genai import errors

    return errors.APIError(503, {"error": {"code": 503, "message": "overloaded"}})


@pytest.mark.parametrize("setting", PROVIDERS)
def test_provider_error_is_reported_with_the_same_kind(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.exc = _overloaded(setting)
    with pytest.raises(llm.LLMError):
        adapter.adapter_cv(CV, OFFRE)
    assert [(e["flow"], e["kind"]) for e in ai.sentry] == [("adapt", "llm_overloaded")]
    assert ai.sentry[0]["provider"] == ("anthropic" if setting else "gemini")


@pytest.mark.parametrize("setting", PROVIDERS)
def test_quota_is_raised_not_reported_as_failure(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)

    def over(_uid):
        raise GeminiQuotaExceeded()

    monkeypatch.setattr(llm, "ensure_budget", over)
    with pytest.raises(GeminiQuotaExceeded):
        adapter.adapter_cv(CV, OFFRE)
    with pytest.raises(GeminiQuotaExceeded):
        adapter.plan_adaptation_todo(CV, OFFRE)
    with pytest.raises(GeminiQuotaExceeded):
        adapter.extract_offre_poste_entreprise("Poste : chef de projet")
    assert ai.sentry == [] and ai.calls(setting) == []


# --- Étapes, retouche, traduction, plan, infos de l'offre ---


@pytest.mark.parametrize("setting", PROVIDERS)
@pytest.mark.parametrize(
    ("step", "payload", "expected"),
    [
        (
            "rewrite_resume",
            {"resume": "Résumé.", "poste_offre": "Chef de projet"},
            {"resume": "Résumé.", "poste_offre": "Chef de projet"},
        ),
        ("optimize_ats", {"mots_cles_cache": "projet"}, {"mots_cles_cache": "projet"}),
    ],
)
def test_steps(ai, monkeypatch, setting, step, payload, expected) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply(payload)
    assert adapter.adapter_cv_for_step(CV, OFFRE, None, step) == expected
    if setting:
        assert ai.claude[0]["output_config"]["format"]["schema"] == adapter.STEP_SCHEMAS[step]


@pytest.mark.parametrize("setting", PROVIDERS)
def test_step_experiences_keeps_ids_and_five_bullets(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply({"experiences": TWEAKS["experiences"]})
    delta = adapter.adapter_cv_for_step(CV, OFFRE, None, "rewrite_experiences")
    assert "Agence fictive de 30 personnes" in ai.system_and_prompt(setting)
    assert [e["id"] for e in delta["experiences"]] == ["exp_1", "exp_2"]
    assert len(delta["experiences"][0]["bullet_points"]) == 5


@pytest.mark.parametrize("setting", PROVIDERS)
def test_refine_returns_only_changed_keys(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply({"resume": "Plus **court**."})
    assert adapter.refine_cv(CV, "raccourcis le résumé") == {"resume": "Plus court."}
    assert "JAMAIS inventer" in ai.system_and_prompt(setting)


@pytest.mark.parametrize("setting", PROVIDERS)
def test_refine_failure_is_raised(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.exc = RuntimeError("down")
    with pytest.raises(llm.LLMError):
        adapter.refine_cv(CV, "raccourcis")


@pytest.mark.parametrize("setting", PROVIDERS)
def test_localize_and_its_fallback(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply({"resume": "Project manager with five years of experience.", "experiences": []})
    out = adapter.localize_cv_for_language(CV, "en")
    assert out["resume"] == "Project manager with five years of experience."
    assert out["experiences"][0]["contexte"] == "Agence fictive de 30 personnes"
    ai.exc = RuntimeError("down")
    assert adapter.localize_cv_for_language(CV, "en")["resume"] == CV["resume"]


@pytest.mark.parametrize("setting", PROVIDERS)
def test_plan_and_its_fallback(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply(
        {
            "steps": [{"id": "optimize_ats", "title": "Mots", "enabled": False, "reason": "R"}],
            "assistant_message": "Allons-y.",
        }
    )
    plan = adapter.plan_adaptation_todo(CV, OFFRE)
    assert [s["id"] for s in plan["steps"]] == [
        "optimize_ats",
        "rewrite_resume",
        "rewrite_experiences",
    ]
    assert plan["steps"][0]["enabled"] is False
    ai.exc = RuntimeError("down")
    assert adapter.plan_adaptation_todo(CV, OFFRE)[
        "steps"
    ] == adapter.fallback_todo_steps_for_offre(OFFRE)


@pytest.mark.parametrize("setting", PROVIDERS)
def test_offre_infos_and_its_fallback(ai, monkeypatch, setting) -> None:
    _use(monkeypatch, "adapt", setting)
    ai.reply({"poste": "Chef de projet", "entreprise": "Entreprise Démo"})
    out = adapter.extract_offre_poste_entreprise("Annonce fictive")
    assert out == {"poste": "Chef de projet", "entreprise": "Entreprise Démo"}
    if setting:
        assert ai.claude[0]["output_config"]["format"]["schema"] == adapter.OFFRE_INFOS_SCHEMA
    ai.exc = RuntimeError("down")
    assert adapter.extract_offre_poste_entreprise("Annonce fictive")["poste"] == ""


# --- Sélection A4 ---


def test_select_a4_schema_lists_the_prompt_ids() -> None:
    schema = select_a4_schema({"experiences": [{"id": "exp_1"}, {}, {"id": "exp_1"}]})
    props = schema["properties"]
    assert props["experience_ids"]["items"]["enum"] == ["exp_1", "exp_2"]
    assert list(props["experience_bullets"]["properties"]) == ["exp_1", "exp_2"]
    assert select_a4_schema({})["properties"]["experience_ids"]["items"] == {"type": "string"}


@pytest.mark.parametrize("setting", PROVIDERS)
def test_select_a4_on_both_providers(ai, monkeypatch, setting) -> None:
    # shortcut: appel direct au client commun avec le schéma ; select_cv_content_for_a4 passe
    # par llm avec AXE-1657 (#466), qui doit y ajouter schema=select_a4_schema(cv).
    _use(monkeypatch, "select_a4", setting)
    ai.reply({"experience_ids": ["exp_1"], "experience_bullets": {"exp_1": 9}})
    sel = llm.generate_json("select_a4", "prompt", schema=select_a4_schema(CV), system="S")
    if setting:
        assert ai.claude[0]["output_config"]["format"]["schema"] == select_a4_schema(CV)
    else:
        assert ai.gemini[0]["model"] == config.GEMINI_MODEL_DEFAULT
    out = apply_selection_to_cv(CV, sel)
    assert [e["id"] for e in out["experiences"]] == ["exp_1"]
    assert len(out["experiences"][0]["bullet_points"]) == 5
    assert out["experiences"][0]["contexte"] == "Agence fictive de 30 personnes"
    assert ai.recorded[0]["op"] == "select_a4"
