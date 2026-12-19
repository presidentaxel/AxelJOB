"""Moins de données personnelles envoyées à l'IA (AXE-1545).

Avant l'appel, les coordonnées (e-mail, téléphone, liens) sont remplacées par
des marqueurs ``[EMAIL_1]``, ``[TEL_1]``, ``[LIEN_1]``. Après l'appel,
``restore`` remet les vraies valeurs partout dans la réponse : le résultat est
identique, mais l'IA (Gemini ou Claude) ne voit jamais ces données.
"""

from __future__ import annotations

import re
from typing import Any

# Lookbehind + 64 car. max (RFC 5321) : temps lin\xc3\xa9aire, m\xc3\xaame sur une longue suite de "+".
_EMAIL_RE = re.compile(r"(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+")
_URL_RE = re.compile(
    r"(?:https?://|www\.)[^\s<>\"']+|\b(?:[\w-]+\.)*(?:linkedin\.com|github\.com)/[^\s<>\"']*",
    re.IGNORECASE,
)
# Français (06 12 34 56 78) ou international (+33 6 12 34 56 78) ; pas les plages d'années.
_PHONE_RE = re.compile(
    r"(?<![\w+])(?:\+\d{1,3}[\s.-]?(?:\(0\)[\s.-]?)?\d{1,4}(?:[\s.-]?\d{2,4}){2,4}"
    r"|0[1-9](?:[\s.-]?\d{2}){4})(?!\w)"
)
_TRAILING_PUNCT = ".,;:)]"


def mask_contacts(text: str) -> tuple[str, dict[str, str]]:
    """(texte masqué, {marqueur: valeur}). Les doublons partagent le même marqueur."""
    mapping: dict[str, str] = {}
    by_value: dict[str, str] = {}

    def _sub(kind: str, pattern: re.Pattern[str], src: str) -> str:
        def repl(m: re.Match[str]) -> str:
            value = m.group(0)
            tail = ""
            while value and value[-1] in _TRAILING_PUNCT:
                value, tail = value[:-1], value[-1] + tail
            if kind == "TEL" and not 9 <= len(re.sub(r"\D", "", value)) <= 15:
                return m.group(0)
            if value not in by_value:
                count = sum(1 for k in mapping if k.startswith(f"[{kind}_"))
                marker = f"[{kind}_{count + 1}]"
                by_value[value], mapping[marker] = marker, value
            return by_value[value] + tail

        return pattern.sub(repl, src)

    # E-mail avant les liens (un e-mail n'est pas un lien), liens avant téléphones.
    out = _sub("EMAIL", _EMAIL_RE, text or "")
    out = _sub("LIEN", _URL_RE, out)
    out = _sub("TEL", _PHONE_RE, out)
    return out, mapping


def restore(value: Any, mapping: dict[str, str]) -> Any:
    """Remet les vraies valeurs à la place des marqueurs, dans tout str/dict/list."""
    if not mapping:
        return value
    if isinstance(value, str):
        for marker, real in mapping.items():
            value = value.replace(marker, real)
        return value
    if isinstance(value, dict):
        return {k: restore(v, mapping) for k, v in value.items()}
    if isinstance(value, list):
        return [restore(v, mapping) for v in value]
    return value


def restore_cv_contacts(cv: dict, mapping: dict[str, str]) -> dict:
    """CV importé : marqueurs remplacés, et coordonnées remises si l'IA a perdu le marqueur."""
    out = restore(cv, mapping)
    fallbacks = {
        "email": _first(mapping, "EMAIL"),
        "telephone": _first(mapping, "TEL"),
        "linkedin": _first(mapping, "LIEN", "linkedin"),
    }
    for key, value in fallbacks.items():
        if value and not str(out.get(key) or "").strip():
            out[key] = value
    return out


def _first(mapping: dict[str, str], kind: str, contains: str = "") -> str:
    return next(
        (v for k, v in mapping.items() if k.startswith(f"[{kind}_") and contains in v.lower()),
        "",
    )
