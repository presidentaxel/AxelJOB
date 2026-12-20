"""Pièces jointes du parcours « Adapter un CV » (PDF, DOCX, photos).

Le texte extrait alimente le plan et l'adaptation. Un PDF sans texte
sélectionnable est refusé ; une photo (capture d'offre, etc.) est lue par
l'IA (AXE-1303, AXE-1579).
"""

from __future__ import annotations

import re
from io import BytesIO
from pathlib import Path

MAX_DOCUMENTS = 3
MAX_DOCUMENT_BYTES = 8 * 1024 * 1024
MAX_CHARS_PER_DOCUMENT = 6000
MAX_CONTEXT_CHARS = 12000
_MIN_TEXT_CHARS = 8


# Signature des formats d'image acceptés -> type MIME envoyé à l'IA.
_IMAGE_SIGNATURES: tuple[tuple[bytes, int, str], ...] = (
    (b"\xff\xd8\xff", 0, "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", 0, "image/png"),
    (b"WEBP", 8, "image/webp"),
    (b"ftypheic", 4, "image/heic"),
    (b"ftypheix", 4, "image/heic"),
    (b"ftypmif1", 4, "image/heif"),
)

IMAGE_TEXT_PROMPT = (
    "Recopie tout le texte lisible de cette image (offre d'emploi, capture d'écran, "
    "document), dans l'ordre de lecture, sans rien ajouter ni commenter. "
    "S'il n'y a aucun texte, réponds exactement : AUCUN_TEXTE"
)


def image_mime_type(file_bytes: bytes) -> str | None:
    """Type MIME d'une image JPEG, PNG, WebP ou HEIC (iPhone), d'après ses premiers octets."""
    for signature, offset, mime in _IMAGE_SIGNATURES:
        if file_bytes[offset : offset + len(signature)] == signature:
            return mime
    return None


# Images acceptées par Claude : 5 Mo en base64 (donc ~3,75 Mo bruts) et 8000 px de côté.
_CLAUDE_IMAGE_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
_CLAUDE_MAX_IMAGE_BYTES = 3_750_000
_CLAUDE_MAX_SIDE = 8000


def _claude_image(file_bytes: bytes, mime: str):
    """Image prête pour Claude : telle quelle si elle passe, sinon JPEG réduit (comme la vision)."""
    from PIL import Image

    from backend.llm import Attachment

    if mime not in _CLAUDE_IMAGE_TYPES:
        # Claude ne lit pas le HEIC / HEIF (iPhone) : conversion en JPEG par pillow-heif.
        try:
            from pillow_heif import register_heif_opener

            register_heif_opener()
            img = Image.open(BytesIO(file_bytes))
            img.load()
        except Exception as exc:
            raise AdaptContextDocError(
                "Les photos HEIC ne sont pas lues : envoie-la en JPEG ou PNG."
            ) from exc
    else:
        try:
            img = Image.open(BytesIO(file_bytes))
        except Exception as exc:
            raise AdaptContextDocError("Impossible de lire cette image.") from exc
        if len(file_bytes) <= _CLAUDE_MAX_IMAGE_BYTES and max(img.size) <= _CLAUDE_MAX_SIDE:
            return Attachment(file_bytes, mime)
    img = img.convert("RGB")
    img.thumbnail((4096, 4096))
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return Attachment(buf.getvalue(), "image/jpeg")


def _image_text(file_bytes: bytes, mime: str, user_id: str | None) -> str:
    """Texte d'une image lu par l'IA : modèle principal puis secours, compté dans le budget."""
    from backend import llm

    image = _claude_image(file_bytes, mime)
    last_error: Exception | None = None
    for usage in ("context_docs", "vision_fallback"):
        try:
            text = llm.generate_text(usage, IMAGE_TEXT_PROMPT, attachments=[image], user_id=user_id)
            break
        except llm.LLMError as exc:
            last_error = exc
    else:
        raise AdaptContextDocError("Impossible de lire cette image.") from last_error
    return "" if text == "AUCUN_TEXTE" else text


class AdaptContextDocError(ValueError):
    """Document refusé (format, poids ou texte illisible)."""


def _safe_filename(name: str) -> str:
    base = Path(name or "document").name
    cleaned = "".join(c for c in base if c.isprintable() and c not in '<>:"/\\|?*')
    cleaned = cleaned.strip().strip(".") or "document"
    return cleaned[:120]


def _pdf_text(file_bytes: bytes) -> str:
    import pdfplumber

    pdf = pdfplumber.open(BytesIO(file_bytes))
    try:
        pages = []
        for page in pdf.pages:
            text = page.extract_text() or ""
            if text.strip():
                pages.append(text)
        return "\n\n".join(pages)
    finally:
        pdf.close()


def extract_adapt_context_document(
    filename: str,
    content_type: str,
    file_bytes: bytes,
    user_id: str | None = None,
) -> dict:
    """Retourne filename, chars et le texte plafonné."""
    raw = file_bytes or b""
    if not raw:
        raise AdaptContextDocError("Le fichier est vide.")
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise AdaptContextDocError("8 Mo maximum par document.")
    name = _safe_filename(filename)
    lower = name.lower()
    from backend.services.docx_text_extract import (
        extract_text_from_docx_bytes,
        is_docx_upload,
        is_legacy_doc,
    )

    if is_legacy_doc(filename=name, content_type=content_type or "", file_bytes=raw):
        raise AdaptContextDocError(
            "Enregistre le fichier en .docx : le format .doc n'est pas accepté."
        )
    if lower.endswith(".pdf") or raw[:5] == b"%PDF-":
        if not lower.endswith(".pdf"):
            name = f"{Path(name).stem[:110]}.pdf"
        try:
            text = _pdf_text(raw)
        except Exception as exc:
            raise AdaptContextDocError("Impossible de lire ce PDF.") from exc
    elif is_docx_upload(filename=name, content_type=content_type or "", file_bytes=raw):
        try:
            text = extract_text_from_docx_bytes(raw)
        except Exception as exc:
            raise AdaptContextDocError("Impossible de lire ce fichier Word.") from exc
    elif mime := image_mime_type(raw):
        text = _image_text(raw, mime, user_id)
        if len(" ".join(text.split())) < _MIN_TEXT_CHARS:
            raise AdaptContextDocError("Aucun texte lisible sur cette image.")
    else:
        raise AdaptContextDocError("Formats acceptés : PDF, DOCX ou photo.")
    text = " ".join((text or "").split())
    if len(text) < _MIN_TEXT_CHARS:
        raise AdaptContextDocError("Ce document ne contient pas assez de texte sélectionnable.")
    text = text[:MAX_CHARS_PER_DOCUMENT]
    return {"filename": name, "chars": len(text), "text": text}


def join_documents_context(documents: list[dict]) -> str:
    """Répartit le plafond entre les pièces pour qu'aucune ne disparaisse."""
    prepared: list[tuple[str, str]] = []
    for doc in documents:
        name = (doc.get("filename") or "document").strip() or "document"
        body = (doc.get("text") or "").strip()
        if body:
            prepared.append((name, body))
    if not prepared:
        return ""
    headers = sum(len(f"### {name}\n") for name, _body in prepared)
    separators = 2 * (len(prepared) - 1)
    room = MAX_CONTEXT_CHARS - headers - separators
    share = max(1, room // len(prepared)) if room > 0 else 1
    chunks = [f"### {name}\n{body[:share].rstrip()}" for name, body in prepared]
    return "\n\n".join(chunks)[:MAX_CONTEXT_CHARS]


def context_document_records(documents_context: str) -> list[dict]:
    text = (documents_context or "").strip()
    if not text:
        return []
    records = []
    for part in re.split(r"\n(?=### )", text):
        header, _, body = part.partition("\n")
        if not header.startswith("### "):
            continue
        name = header[4:].strip()[:120] or "document"
        records.append({"filename": name, "chars": len(body.strip())})
    return records


def apply_documents_context(offre: dict, documents_context: str) -> dict:
    text = (documents_context or "").strip()[:MAX_CONTEXT_CHARS]
    if not text:
        return offre
    out = dict(offre)
    out["documents_contexte"] = text
    out["context_documents"] = context_document_records(text)
    return out
