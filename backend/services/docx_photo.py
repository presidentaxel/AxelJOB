"""Photo du CV pour l'export Word (AXE-1299).

Word ne sait ni recadrer en cercle ni appliquer ``object-fit: cover`` : on produit un PNG
déjà recadré, avec la même règle que le PDF (template.css et ``layout_renderer``) :
cadre ``border-box`` (la bordure mord sur le cadre), image en ``cover`` centrée sur le
point focal, zoom autour de ce point, coins arrondis ou cercle, opacité.
"""

from __future__ import annotations

import re
from io import BytesIO

# Résolution du PNG produit (le DOCX l'affiche à sa taille en points).
_DPI = 300
# Sur-échantillonnage des masques : bords du cercle lissés.
_SUPER = 4


def parse_css_color(value: str | None) -> tuple[int, int, int, int] | None:
    """``#rgb``, ``#rrggbb``, ``#rrggbbaa`` ou ``rgb()/rgba()`` (alpha 0-1) -> RGBA."""
    raw = str(value or "").strip()
    m = re.fullmatch(r"#([0-9a-fA-F]{3,8})", raw)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        if len(h) not in (6, 8):
            return None
        a = int(h[6:8], 16) if len(h) == 8 else 255
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
    low = raw.lower()
    # Sans regex (CodeQL py/polynomial-redos) : « rgb( » ou « rgba( », puis « ) » final unique.
    head = "rgba(" if low.startswith("rgba(") else "rgb(" if low.startswith("rgb(") else ""
    if head and low.endswith(")") and len(low) <= 64:
        inner = low[len(head) : -1]
        if "(" in inner or ")" in inner:
            return None
        parts = [p.strip() for p in inner.split(",")]
        try:
            r, g, b = (int(float(p)) for p in parts[:3])
            a = float(parts[3]) if len(parts) > 3 else 1.0
        except (ValueError, IndexError):
            return None
        return (r, g, b, round(max(0.0, min(1.0, a)) * 255))
    return None


def framed_photo_png(
    data: bytes,
    width_pt: float,
    height_pt: float,
    *,
    circle: bool = False,
    radius_pt: float = 0,
    border: tuple[float, str] | None = None,
    focal: tuple[float, float] = (50, 50),
    zoom: float = 1,
    opacity: float = 1,
) -> bytes | None:
    """PNG (fond transparent) de la photo telle qu'affichée dans le PDF ; None si illisible."""
    from PIL import Image, ImageChops, ImageDraw, ImageOps

    try:
        src = ImageOps.exif_transpose(Image.open(BytesIO(data))).convert("RGBA")
    except Exception:
        return None
    k = _DPI / 72.0
    w, h = max(1, round(width_pt * k)), max(1, round(height_pt * k))
    bw = max(0.0, border[0]) * k if border else 0.0
    bcol = parse_css_color(border[1]) if border else None
    if bcol is None:
        bw = 0.0

    # Zone image = cadre moins la bordure (box-sizing: border-box).
    iw, ih = max(1, round(w - 2 * bw)), max(1, round(h - 2 * bw))
    fx, fy = focal[0] / 100.0, focal[1] / 100.0
    z = max(1.0, zoom)
    s = max(iw / src.width, ih / src.height)  # object-fit: cover
    offx, offy = (iw - src.width * s) * fx, (ih - src.height * s) * fy  # object-position
    ox, oy = fx * iw, fy * ih  # transform-origin du zoom
    box = (
        (ox - ox / z - offx) / s,
        (oy - oy / z - offy) / s,
        (ox + (iw - ox) / z - offx) / s,
        (oy + (ih - oy) / z - offy) / s,
    )
    resample = Image.Resampling.LANCZOS
    inner = src.resize((iw, ih), resample, box=box)

    def mask(size: tuple[int, int], rad: float) -> Image.Image:
        big = Image.new("L", (size[0] * _SUPER, size[1] * _SUPER), 0)
        rect = (0, 0, big.width - 1, big.height - 1)
        draw = ImageDraw.Draw(big)
        if circle:
            draw.ellipse(rect, fill=255)
        elif rad > 0:
            draw.rounded_rectangle(rect, radius=rad * _SUPER, fill=255)
        else:
            draw.rectangle(rect, fill=255)
        return big.resize(size, resample)

    rad = radius_pt * k
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if bw and bcol:
        ring = Image.new("RGBA", (w, h), bcol)
        ring.putalpha(Image.eval(mask((w, h), rad), lambda v: v * bcol[3] // 255))
        out = ring
        # Le PDF découpe l'image avec le même rayon que le cadre (cercle : 50 % de la zone).
        inner_mask = mask((iw, ih), rad)
        hole = Image.new("RGBA", (iw, ih), (0, 0, 0, 0))
        out.paste(hole, (round(bw), round(bw)), inner_mask)
    else:
        inner_mask = mask((iw, ih), rad)
    inner.putalpha(ImageChops.multiply(inner.getchannel("A"), inner_mask))
    out.alpha_composite(inner, (round(bw), round(bw)))
    if opacity < 1:
        a = out.getchannel("A").point(lambda v: round(v * max(0.0, opacity)))
        out.putalpha(a)
    buf = BytesIO()
    out.save(buf, "PNG", optimize=True)
    return buf.getvalue()


def add_photo_run(paragraph, png: bytes, width_pt: float, height_pt: float):
    """Image en ligne (pas de zone flottante : l'ordre de lecture reste celui du texte)."""
    from docx.shared import Pt

    run = paragraph.add_run()
    run.add_picture(BytesIO(png), width=Pt(width_pt), height=Pt(height_pt))
    for doc_pr in run._r.iter():
        if doc_pr.tag.endswith("}docPr"):
            doc_pr.set("descr", "Photo")
    return run


# Photo LinkedIn restée en URL (import vers Storage échoué) : seuls les hôtes d'images de
# LinkedIn. L'URL appelée part de l'origine écrite ici, jamais de celle du client (anti-SSRF).
_LINKEDIN_IMAGE_ORIGINS = {
    host: f"https://{host}"
    for host in (
        "media.licdn.com",
        "media-exp1.licdn.com",
        "media-exp2.licdn.com",
        "media-exp3.licdn.com",
        "static.licdn.com",
    )
}
_MAX_PHOTO_BYTES = 5 * 1024 * 1024  # même plafond que l'import LinkedIn
_TIMEOUT_S = 8
_MAX_REDIRECTS = 3


def _safe_linkedin_url(url: str) -> str | None:
    """URL à appeler (origine fixe + chemin), ou None si l'adresse n'est pas une image LinkedIn."""
    from urllib.parse import urlsplit

    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        return None
    origin = _LINKEDIN_IMAGE_ORIGINS.get(host)
    if parts.scheme != "https" or port not in (None, 443) or origin is None:
        return None
    path = parts.path if parts.path.startswith("/") else "/" + parts.path
    return origin + path + (f"?{parts.query}" if parts.query else "")


def is_linkedin_image_url(url: str) -> bool:
    return _safe_linkedin_url(url) is not None


def fetch_linkedin_photo(url: str) -> bytes | None:
    """Télécharge une photo LinkedIn (HTTPS, *.licdn.com, redirections dans ce domaine
    seulement, délai et taille bornés, réponse image). None sinon."""
    from urllib.parse import urljoin

    import requests

    for _ in range(_MAX_REDIRECTS + 1):
        safe = _safe_linkedin_url(url)
        if safe is None:
            return None
        try:
            with requests.get(safe, timeout=_TIMEOUT_S, stream=True, allow_redirects=False) as r:
                if r.is_redirect:
                    url = urljoin(safe, r.headers.get("Location") or "")
                    continue
                ctype = (r.headers.get("Content-Type") or "").lower()
                if r.status_code != 200 or not ctype.startswith("image/"):
                    return None
                if int(r.headers.get("Content-Length") or 0) > _MAX_PHOTO_BYTES:
                    return None
                data = b""
                for chunk in r.iter_content(64 * 1024):
                    data += chunk
                    if len(data) > _MAX_PHOTO_BYTES:
                        return None
                return data or None
        except (requests.RequestException, ValueError):
            return None
    return None
