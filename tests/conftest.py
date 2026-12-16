"""Fixtures communes aux tests."""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def _reset_ai_health():
    """L'état santé IA est global : un appel IA simulé ne doit pas déclencher d'alerte ailleurs."""
    from backend.gemini_health import reset_ai_health_for_tests

    reset_ai_health_for_tests()
    yield
    reset_ai_health_for_tests()
