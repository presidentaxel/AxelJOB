"""Client IA commun (AXE-1576) : un seul point d'entrée vers Claude (Gemini retiré, AXE-1583).

Chaque usage lit son réglage ``LLM_<USAGE>=fournisseur:modèle`` (par exemple
``LLM_LINKEDIN=anthropic:claude-haiku-5-5``) ; seul le fournisseur ``anthropic``
est accepté. Sans variable, l'usage prend son modèle par défaut (``_DEFAULTS``).
"""

from __future__ import annotations

import base64
import json
import os
import re
import time
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from backend.gemini_usage import ensure_budget

PROVIDERS = ("anthropic",)

# Modèle par défaut de chaque usage (banc d'essai, docs/bench-llm.md).
_HAIKU = "claude-haiku-5-5"
_SONNET = "claude-sonnet-5-5"
_DEFAULTS = {
    "linkedin": _HAIKU,
    "adapt": _SONNET,
    "select_a4": _SONNET,
    "letter": _SONNET,
    "import": _HAIKU,
    "import_fallback": _SONNET,
    "vision": _HAIKU,
    # Secours de la vision et des photos jointes (AXE-1579).
    "vision_fallback": _SONNET,
    "context_docs": _HAIKU,
    "health": _HAIKU,
}
USAGES = tuple(_DEFAULTS)

# USD par million de tokens (entrée, sortie).
_ANTHROPIC_PRICES = {
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-sonnet-5-5": (2.00, 10.00),
    "claude-opus-5-5": (4.00, 20.00),
}
# Haiku 5.5 : tarif plus haut au-delà de 100K tokens d'entrée.
_HAIKU_LONG_PROMPT = (100_000, (0.50, 2.50))
# Modèles qui acceptent le repli côté serveur en cas de refus (Haiku n'en a pas).
_FALLBACK_MODELS = frozenset({"claude-sonnet-5-5", "claude-opus-5-5"})
_FALLBACK_BETA = "server-side-fallback-2026-07-01"


@dataclass(frozen=True)
class Attachment:
    """Fichier joint au prompt : image (jpeg, png, gif, webp) ou PDF."""

    data: bytes
    media_type: str


class LLMError(Exception):
    """Échec d'un appel IA, déjà classé pour Sentry (``kind`` de sentry_business)."""

    def __init__(self, kind: str, message: str, provider: str = "", model: str = "") -> None:
        super().__init__(message)
        self.kind = kind
        self.provider = provider
        self.model = model


def model_for(usage: str) -> tuple[str, str]:
    """(fournisseur, modèle) de l'usage, depuis ``LLM_<USAGE>`` ou le modèle par défaut."""
    if usage not in _DEFAULTS:
        raise ValueError(f"Usage IA inconnu : {usage}")
    raw = (os.environ.get(f"LLM_{usage.upper()}") or "").strip()
    if not raw:
        return "anthropic", _DEFAULTS[usage]
    provider, sep, model = raw.partition(":")
    provider, model = provider.strip().lower(), model.strip()
    if not sep or provider not in PROVIDERS or not model:
        raise ValueError(f"LLM_{usage.upper()} attend « fournisseur:modèle », reçu « {raw} »")
    return provider, model


def cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    """Coût d'un appel au tarif du modèle. Modèle Claude inconnu : tarif Opus (prudent)."""
    price = _ANTHROPIC_PRICES.get(model, _ANTHROPIC_PRICES["claude-opus-5-5"])
    if model == _HAIKU and input_tokens > _HAIKU_LONG_PROMPT[0]:
        price = _HAIKU_LONG_PROMPT[1]
    return (input_tokens * price[0] + output_tokens * price[1]) / 1_000_000


def generate_text(
    usage: str,
    prompt: str,
    *,
    system: str | None = None,
    attachments: Sequence[Attachment] = (),
    user_id: str | None = None,
    max_tokens: int = 8192,
) -> str:
    """Texte généré pour l'usage.

    Vérifie le plafond IA du compte avant l'appel (GeminiQuotaExceeded) et
    enregistre tokens et coût après. Lève LLMError en cas d'échec.
    """
    return _generate(usage, prompt, system, attachments, user_id, max_tokens, None)


def generate_json(
    usage: str,
    prompt: str,
    *,
    schema: dict | None = None,
    system: str | None = None,
    attachments: Sequence[Attachment] = (),
    user_id: str | None = None,
    max_tokens: int = 16000,
) -> Any:
    """JSON généré pour l'usage. Avec ``schema``, Claude le respecte (sorties structurées).
    Lève LLMError si la réponse n'est pas du JSON."""
    text = _generate(usage, prompt, system, attachments, user_id, max_tokens, schema)
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    try:
        return json.loads(match.group(1) if match else text)
    except ValueError as exc:
        provider, model = model_for(usage)
        raise LLMError("gemini_unparseable", "Réponse IA non JSON", provider, model) from exc


def _generate(
    usage: str,
    prompt: str,
    system: str | None,
    attachments: Sequence[Attachment],
    user_id: str | None,
    max_tokens: int,
    schema: dict | None,
) -> str:
    provider, model = model_for(usage)
    if not (os.environ.get("ANTHROPIC_API_KEY") or "").strip():
        raise LLMError("gemini_api_error", "ANTHROPIC_API_KEY absente", provider, model)
    ensure_budget(user_id)
    from backend.gemini_health import record_ai_call

    start = time.perf_counter()
    try:
        text, input_tokens, output_tokens, unusable = _call_anthropic(
            model, prompt, system, attachments, max_tokens, schema
        )
    except Exception as exc:
        record_ai_call(provider, model, error=exc)
        raise LLMError(_classify(exc), str(exc)[:300], provider, model) from exc
    record_ai_call(provider, model, duration_ms=(time.perf_counter() - start) * 1000)
    if input_tokens or output_tokens:
        from backend.db import record_gemini_usage

        record_gemini_usage(
            user_id,
            usage,
            input_tokens,
            output_tokens,
            provider=provider,
            model=model,
            cost_usd=cost_usd(model, input_tokens, output_tokens),
        )
    if unusable or not (text or "").strip():
        raise LLMError("gemini_empty", unusable or "Réponse IA vide", provider, model)
    return text.strip()


def _classify(exc: BaseException) -> str:
    """Catégorie Sentry de l'échec (statut HTTP du SDK). Noms gemini_* : historiques."""
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    blob = f"{type(exc).__name__} {exc}".lower()
    if status in (529, 503) or "overloaded" in blob:
        return "llm_overloaded"
    if status == 429:
        return "llm_rate_limited"
    if status == 400 and ("prompt is too long" in blob or ("token" in blob and "exceed" in blob)):
        return "llm_context_too_long"
    if any(t in blob for t in ("timeout", "timed out", "deadline")):
        return "gemini_timeout"
    return "gemini_api_error"


# --- Anthropic ---

_anthropic: Any = None


def _anthropic_client() -> Any:
    global _anthropic
    if _anthropic is None:
        import anthropic

        _anthropic = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    return _anthropic


def _anthropic_block(att: Attachment) -> dict:
    source = {
        "type": "base64",
        "media_type": att.media_type,
        "data": base64.standard_b64encode(att.data).decode(),
    }
    kind = "document" if att.media_type == "application/pdf" else "image"
    return {"type": kind, "source": source}


def _call_anthropic(
    model: str,
    prompt: str,
    system: str | None,
    attachments: Sequence[Attachment],
    max_tokens: int,
    schema: dict | None,
) -> tuple[str | None, int, int, str | None]:
    # Jamais temperature / top_p / top_k : refusés par l'API (version 2026-10-21).
    content = [_anthropic_block(a) for a in attachments] + [{"type": "text", "text": prompt}]
    params: dict[str, Any] = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": [{"role": "user", "content": content}],
        "inference_geo": "global",
    }
    if system:
        params["system"] = system
    if schema:
        params["output_config"] = {"format": {"type": "json_schema", "schema": schema}}
    client = _anthropic_client()
    if model in _FALLBACK_MODELS:
        response = client.beta.messages.create(
            **params, betas=[_FALLBACK_BETA], fallbacks="default"
        )
    else:
        response = client.messages.create(**params)
    usage = response.usage
    input_tokens = sum(
        int(getattr(usage, f, 0) or 0)
        for f in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")
    )
    output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
    if response.stop_reason not in ("end_turn", "stop_sequence"):
        # Refus ou réponse coupée (max_tokens) : inutilisable, mais facturée.
        return (
            None,
            input_tokens,
            output_tokens,
            f"Réponse IA inutilisable ({response.stop_reason})",
        )
    text = "".join(b.text for b in response.content if b.type == "text")
    return text, input_tokens, output_tokens, None
