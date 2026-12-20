"""
Plafond IA par compte (Supabase). Nom de fichier historique (Gemini retiré, AXE-1583).
Limite par compte = LLM_BUDGET_EUR (défaut 10 €) ; dépassement = blocage soft (message générique, pas "tokens").
Le suivi des tokens et du coût est écrit par backend/llm.py.
"""

from __future__ import annotations

from backend.db import check_gemini_budget


class GeminiQuotaExceeded(Exception):
    """Levée quand le compte a dépassé son plafond IA (limite €). À convertir en 429 côté API.
    Nom historique, gardé tel quel."""


def ensure_budget(user_id: str | None) -> None:
    """
    Vérifie que le compte est sous son plafond IA.
    Lève GeminiQuotaExceeded si dépassement (à convertir en HTTP 429 côté FastAPI).
    À appeler avant chaque appel IA.
    """
    allowed, _used_usd, _limit_usd = check_gemini_budget(user_id)
    if not allowed:
        from backend.sentry_business import capture_adapt_gemini_failure

        capture_adapt_gemini_failure(kind="gemini_quota")
        raise GeminiQuotaExceeded()
