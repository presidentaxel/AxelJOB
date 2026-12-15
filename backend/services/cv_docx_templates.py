"""Export Word fidèle aux 7 modèles classiques (AXE-1298).

Chaque modèle reprend la structure, les couleurs, les polices et les décors de son
``templates/<id>/template.css`` (valeurs relevées sur le rendu PDF, en px CSS ; 1 px = 0,75 pt).
Le texte reste dans le corps du document (paragraphes et tableau à deux colonnes, dans
l'ordre du PDF) ; seuls les fonds pleine hauteur (colonne teintée, bandeau) sont des
rectangles sans texte placés derrière le texte, dans l'en-tête de page.

S'appuie sur les styles Word natifs d'AXE-1300 : rubriques en « Titre 1 », texte en
« Normal », puces en « Liste à puces ».
"""

from __future__ import annotations

from io import BytesIO
from typing import Any

from backend.config import cv_bullets
from backend.services.cv_docx_export import (
    _parse_hex_color,
    _set_cell_shading,
    _set_core_properties,
    _setup_styles,
)
from backend.services.cv_text_export import _as_str
from backend.services.docx_photo import add_photo_run, framed_photo_png

TEMPLATE_IDS = ("bold", "classic", "creative", "elegant", "executive", "minimal", "modern")

# Polices web absentes de Word : repli fixe (décision du 07/12, AXE-1298).
FONT_FALLBACK = {"Inter": "Arial", "Plus Jakarta Sans": "Calibri"}

# Police du corps de chaque modèle (``font-family`` de body dans template.css).
_BODY_FONT = {
    "bold": "Plus Jakarta Sans",
    "classic": "Arial",
    "creative": "Plus Jakarta Sans",
    "elegant": "Inter",
    "executive": "Inter",
    "minimal": "Inter",
    "modern": "Inter",
}

HEADING_RUN_STYLE = "Police des titres"

# Photo ronde partout (border-radius: 50 %) ; bordure (px, couleur) de chaque template.css.
_PHOTO_BORDER = {
    "bold": (3, "accent"),
    "classic": (2, "#ffffff"),
    "creative": (3, "accent"),
    "elegant": (2, "accent"),
    "executive": (2.5, "accent"),
    "modern": (3, "rgba(255,255,255,0.3)"),
}
# Taille du PDF quand photo_size est hors de 40-160 px (repli de --cv-photo-size à l'impression).
_PHOTO_FALLBACK_PX = {
    "bold": 50,
    "classic": 46,
    "creative": 64,
    "elegant": 46,
    "executive": 48,
    "modern": 60,
}

A4_W_PT = 595.3
A4_H_PT = 841.9
WHITE = "#ffffff"


def _px(v: float) -> float:
    return v * 0.75


def word_font(name: str | None) -> str:
    name = (name or "").strip()
    return FONT_FALLBACK.get(name, name)


def _hex6(color: str) -> str:
    s = (color or "").strip().lstrip("#")
    if len(s) == 3:
        s = "".join(ch * 2 for ch in s)
    return s.upper() if len(s) == 6 else "000000"


def _blend(fg: str, alpha: float, bg: str) -> str:
    """Couleur CSS rgba(fg, alpha) posée sur bg, en hex opaque (Word n'a pas d'alpha)."""
    f, b = _hex6(fg), _hex6(bg)
    out = [
        round(int(f[i : i + 2], 16) * alpha + int(b[i : i + 2], 16) * (1 - alpha))
        for i in (0, 2, 4)
    ]
    return "#" + "".join(f"{c:02X}" for c in out)


# --- Données affichées (mêmes filtres et limites que backend/cv_html_render.py) -------------


def _display_data(cv: dict, selection_a4: dict | None) -> dict[str, Any]:
    if selection_a4:
        try:
            from backend.services.cv_select_a4 import apply_selection_to_cv

            cv = apply_selection_to_cv(cv, selection_a4)
        except Exception:
            pass
    use_sel = bool(selection_a4)
    exps = []
    for exp in cv.get("experiences") or []:
        if not isinstance(exp, dict):
            continue
        if exp.get("poste") or exp.get("entreprise") or any(exp.get("bullet_points") or []):
            exps.append(
                {
                    **{k: _as_str(exp.get(k)) for k in ("poste", "entreprise", "lieu")},
                    **{k: _as_str(exp.get(k)) for k in ("date_debut", "date_fin", "secteur")},
                    "clients": _as_str(exp.get("clients")),
                    "contexte": _as_str(exp.get("contexte")).strip(),
                    "bullets": cv_bullets(exp.get("bullet_points")),
                }
            )
    forms = [
        f
        for f in (cv.get("formations") or [])
        if isinstance(f, dict)
        and (f.get("diplome") or f.get("etablissement") or f.get("date") or f.get("mention"))
    ]
    certs = [
        c
        for c in (cv.get("certifications") or [])
        if isinstance(c, dict) and (c.get("nom") or c.get("organisme") or c.get("date"))
    ]
    projs = [
        p
        for p in (cv.get("projets") or [])
        if isinstance(p, dict) and (p.get("nom") or p.get("description"))
    ]
    comp = cv.get("competences") if isinstance(cv.get("competences"), dict) else {}
    langues = [
        lg
        for lg in (comp.get("langues") or [])
        if isinstance(lg, dict) and (lg.get("langue") or lg.get("niveau"))
    ]
    tools_raw = comp.get("logiciels") or comp.get("informatiques") or []
    autres_raw = comp.get("autres") or cv.get("loisirs") or []
    return {
        "name": " ".join(x for x in (_as_str(cv.get("prenom")), _as_str(cv.get("nom"))) if x),
        "titre": _as_str(cv.get("titre_professionnel")),
        "resume": _as_str(cv.get("resume")),
        "telephone": _as_str(cv.get("telephone")),
        "email": _as_str(cv.get("email")),
        "linkedin": _as_str(cv.get("linkedin")),
        "experiences": exps[: 20 if use_sel else 15],
        "formations": forms[: 10 if use_sel else 8],
        "certifications": certs,
        "projets": projs[: 10 if use_sel else 5],
        "langues": langues,
        "techniques": [_as_str(x) for x in (comp.get("techniques") or []) if _as_str(x)],
        "tools": [_as_str(x) for x in tools_raw if _as_str(x)],
        "autres": (
            [_as_str(x) for x in autres_raw if _as_str(x)] if isinstance(autres_raw, list) else []
        ),
    }


def _exp_dates(exp: dict, *, with_lieu: bool = True) -> str:
    out = ""
    if exp["date_debut"] or exp["date_fin"]:
        out = f"{exp['date_debut']} - {exp['date_fin']}"
    if with_lieu and exp["lieu"]:
        out = f"{out} · {exp['lieu']}" if out else exp["lieu"]
    return out


def _form_label(form: dict) -> str:
    etab, dip = _as_str(form.get("etablissement")), _as_str(form.get("diplome"))
    return f"{etab} - {dip}" if etab and dip else etab or dip


def _cert_label(c: dict) -> str:
    out = _as_str(c.get("nom"))
    org = _as_str(c.get("organisme"))
    if org:
        out = f"{out} - {org}" if out else org
    date = _as_str(c.get("date"))
    if date:
        out = f"{out} · {date}" if out else date
    return out


def _lang_label(lg: dict) -> str:
    return f"{_as_str(lg.get('langue'))} - {_as_str(lg.get('niveau'))}"


# --- Primitives Word ---------------------------------------------------------------------------


def _para(
    container: Any,
    *,
    style: str | None = None,
    align: str | None = None,
    before: float = 0,
    after: float = 0,
    left: float = 0,
    right: float = 0,
    hanging: float = 0,
    line: float | None = None,
    keep_next: bool = False,
) -> Any:
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
    from docx.shared import Pt

    p = container.add_paragraph(style=style)
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    if left or hanging:
        pf.left_indent = Pt(left)
    if right:
        pf.right_indent = Pt(right)
    if hanging:
        pf.first_line_indent = Pt(-hanging)
    if line:
        pf.line_spacing = Pt(line)
        pf.line_spacing_rule = WD_LINE_SPACING.AT_LEAST
    if align:
        pf.alignment = {
            "center": WD_ALIGN_PARAGRAPH.CENTER,
            "right": WD_ALIGN_PARAGRAPH.RIGHT,
            "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
        }[align]
    if keep_next:
        pf.keep_with_next = True
    return p


def _run(
    p: Any,
    text: str,
    *,
    size: float | None = None,
    bold: bool | None = None,
    italic: bool | None = None,
    color: str | None = None,
    heading_font: bool = False,
    caps: bool = False,
    spacing: float | None = None,
    shade: str | None = None,
) -> Any:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt

    r = p.add_run(text)
    if size:
        r.font.size = Pt(size)
    if bold is not None:
        r.bold = bold
    if italic is not None:
        r.italic = italic
    rgb = _parse_hex_color(color)
    if rgb is not None:
        r.font.color.rgb = rgb
    if heading_font:
        # Style de caractère plutôt qu'une police posée sur le run (AXE-1300 : la police se
        # change depuis les styles).
        r.style = HEADING_RUN_STYLE
    if caps:
        r.font.all_caps = True
    rpr = r._r.get_or_add_rPr()
    if spacing:
        sp = OxmlElement("w:spacing")
        sp.set(qn("w:val"), str(round(spacing * 20)))
        rpr.append(sp)
    if shade:
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), _hex6(shade))
        rpr.append(shd)
    return r


def _border(p: Any, side: str, color: str, width_pt: float, space_pt: float = 1) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    ppr = p._p.get_or_add_pPr()
    pbdr = ppr.find(qn("w:pBdr"))
    if pbdr is None:
        pbdr = OxmlElement("w:pBdr")
        ppr.append(pbdr)
    el = OxmlElement(f"w:{side}")
    el.set(qn("w:val"), "single")
    el.set(qn("w:sz"), str(max(2, round(width_pt * 8))))
    el.set(qn("w:space"), str(round(space_pt)))
    el.set(qn("w:color"), _hex6(color))
    pbdr.append(el)
    # Ordre imposé par le schéma OOXML : top, left, bottom, right.
    order = {"top": 0, "left": 1, "bottom": 2, "right": 3}
    pbdr[:] = sorted(pbdr, key=lambda e: order.get(e.tag.rsplit("}", 1)[-1], 9))


def _right_tab(p: Any, pos_pt: float) -> None:
    from docx.enum.text import WD_TAB_ALIGNMENT
    from docx.shared import Pt

    p.paragraph_format.tab_stops.add_tab_stop(Pt(pos_pt), WD_TAB_ALIGNMENT.RIGHT)


def _heading(
    container: Any,
    text: str,
    *,
    size: float,
    color: str,
    heading_font: bool = True,
    caps: bool = False,
    spacing: float | None = None,
    before: float = 0,
    after: float = 0,
    bottom: tuple[str, float, float] | None = None,
    left_bar: tuple[str, float, float] | None = None,
    align: str | None = None,
) -> Any:
    """Rubrique en style « Titre 1 » avec le décor du modèle (filet bas ou barre gauche)."""
    p = _para(container, style="Heading 1", before=before, after=after, keep_next=True, align=align)
    # La police des titres vient du style « Titre 1 ».
    _run(p, text, size=size, bold=True, color=color, caps=caps, spacing=spacing)
    if bottom:
        _border(p, "bottom", *bottom)
    if left_bar:
        _border(p, "left", *left_bar)
    return p


def _setup_bullets(doc: Any, glyph: str, color: str, font: str) -> None:
    """Puce native (style « Liste à puces ») avec le caractère du modèle (-, ▸)."""
    from docx.oxml.ns import qn

    numbering = doc.part.numbering_part.element
    num_id = doc.styles["List Bullet"].element.pPr.find(qn("w:numPr")).find(qn("w:numId"))
    num_id = num_id.get(qn("w:val"))
    num = next(n for n in numbering.findall(qn("w:num")) if n.get(qn("w:numId")) == num_id)
    abs_id = num.find(qn("w:abstractNumId")).get(qn("w:val"))
    abstract = next(
        a for a in numbering.findall(qn("w:abstractNum")) if a.get(qn("w:abstractNumId")) == abs_id
    )
    lvl = abstract.find(qn("w:lvl"))
    lvl.find(qn("w:lvlText")).set(qn("w:val"), glyph)
    # Puce suivie d'une espace (comme « - texte » dans le PDF), pas d'un taquet.
    lvl_ppr = lvl.find(qn("w:pPr"))
    for tabs in lvl_ppr.findall(qn("w:tabs")):
        lvl_ppr.remove(tabs)
    from docx.oxml import OxmlElement

    suff = OxmlElement("w:suff")
    suff.set(qn("w:val"), "space")
    lvl.find(qn("w:lvlText")).addprevious(suff)
    rpr = lvl.find(qn("w:rPr"))
    for child in list(rpr):
        rpr.remove(child)
    fonts = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        fonts.set(qn(attr), font)
    rpr.append(fonts)
    col = OxmlElement("w:color")
    col.set(qn("w:val"), _hex6(color))
    rpr.append(col)


def _bullet(
    container: Any, text: str, *, size: float, color: str, indent: float, line: float
) -> Any:
    p = _para(container, style="List Bullet", left=indent, hanging=indent, line=line)
    _run(p, text, size=size, color=color)
    return p


def _page_setup(doc: Any, *, left: float, right: float, top: float, bottom: float) -> Any:
    from docx.shared import Pt

    section = doc.sections[0]
    section.page_width = Pt(A4_W_PT)
    section.page_height = Pt(A4_H_PT)
    section.left_margin, section.right_margin = Pt(left), Pt(right)
    section.top_margin, section.bottom_margin = Pt(top), Pt(bottom)
    section.header_distance = section.footer_distance = Pt(0)
    return section


_RECT_XML = (
    '<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
    ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
    ' xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">'
    "<w:drawing>"
    '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="{z}"'
    ' behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1">'
    '<wp:simplePos x="0" y="0"/>'
    '<wp:positionH relativeFrom="page"><wp:posOffset>{x}</wp:posOffset></wp:positionH>'
    '<wp:positionV relativeFrom="page"><wp:posOffset>{y}</wp:posOffset></wp:positionV>'
    '<wp:extent cx="{w}" cy="{h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>'
    '<wp:docPr id="{id}" name="Fond {id}"/><wp:cNvGraphicFramePr/>'
    '<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">'
    '<wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{w}" cy="{h}"/></a:xfrm>'
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
    '<a:solidFill><a:srgbClr val="{fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></wps:spPr>'
    "<wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>"
)


def _page_rects(
    header: Any, rects: list[tuple[float, float, float, float, str]], *, first_id: int = 900
) -> None:
    """Fonds décoratifs (sans texte) répétés sur chaque page, derrière le texte."""
    from docx.oxml import parse_xml
    from docx.shared import Pt

    header.is_linked_to_previous = False
    p = header.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = Pt(1)
    for i, (x, y, w, h, fill) in enumerate(rects):
        emu = [round(v * 12700) for v in (x, y, w, h)]
        p._p.append(
            parse_xml(
                _RECT_XML.format(
                    x=emu[0],
                    y=emu[1],
                    w=emu[2],
                    h=emu[3],
                    fill=_hex6(fill),
                    z=1000 + i,
                    id=first_id + i,
                )
            )
        )


def _table(
    container: Any, widths: list[float], margins: list[tuple[float, ...]], rows: int = 1
) -> Any:
    """Tableau sans bordure, largeurs fixes ; margins[i] = (haut, droite, bas, gauche) en pt,
    appliquées à la colonne i de chaque ligne."""
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt

    table = container.add_table(rows=rows, cols=len(widths))
    table.autofit = False
    tbl_pr = table._tbl.tblPr
    ind = OxmlElement("w:tblInd")
    ind.set(qn("w:w"), "0")
    ind.set(qn("w:type"), "dxa")
    tbl_pr.append(ind)
    for col, w in zip(table.columns, widths, strict=True):
        col.width = Pt(w)
    for row in table.rows:
        for cell, w, m in zip(row.cells, widths, margins, strict=True):
            cell.width = Pt(w)
            _cell_margins(cell, m)
    return table


def _cell_margins(cell: Any, m: tuple[float, ...]) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:tcMar")):
        tc_pr.remove(old)
    mar = OxmlElement("w:tcMar")
    for side, val in zip(("top", "right", "bottom", "left"), m, strict=True):
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:w"), str(round(val * 20)))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tc_pr.append(mar)


def _cell_border(cell: Any, side: str, color: str, width_pt: float) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    tc_pr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    el = OxmlElement(f"w:{side}")
    el.set(qn("w:val"), "single")
    el.set(qn("w:sz"), str(max(2, round(width_pt * 8))))
    el.set(qn("w:space"), "0")
    el.set(qn("w:color"), _hex6(color))
    borders.append(el)
    tc_pr.append(borders)


def _clean_cell(cell: Any) -> None:
    """Retire le paragraphe vide créé par python-docx dans chaque cellule."""
    first = cell.paragraphs[0]
    if not first.text and len(cell.paragraphs) > 1:
        first._p.getparent().remove(first._p)


# --- Contenu commun ----------------------------------------------------------------------------


def _experience_block(
    cell: Any,
    exp: dict,
    st: dict,
    t: dict,
    width: float,
    *,
    last: bool,
) -> None:
    """Entreprise + dates (à droite), fonction, puces, clients (classic, bold, executive, modern,
    creative, elegant)."""
    p = _para(cell, after=_px(2), line=t["line"] * t["fs_ent"], keep_next=True)
    _right_tab(p, width)
    _run(
        p,
        st["organization"],
        size=t["fs_ent"] * 0.9,
        bold=t["label_bold"],
        color=t["label_color"],
    )
    _run(p, exp["entreprise"], size=t["fs_ent"], bold=True, color=t["ent_color"])
    dates = _exp_dates(exp)
    if dates:
        _run(p, "\t" + dates, size=t["fs_dates"], bold=t["dates_bold"], color=t["dates_color"])
    poste = exp["poste"] + (f" - {exp['secteur']}" if exp["secteur"] else "")
    p = _para(cell, before=t.get("poste_before", 0), after=_px(3), line=t["line"] * t["fs_body"])
    _run(
        p,
        st["function"],
        size=t["poste_label_size"],
        italic=t["poste_italic"],
        bold=t["poste_bold"],
        color=t["label_color_poste"],
    )
    _run(
        p,
        poste,
        size=t["fs_body"],
        italic=t["poste_italic"],
        bold=t["poste_bold"],
        color=t["poste_color"],
    )
    # Contexte en petit, comme le HTML : sur la ligne du poste (Élégant) ou dessous (AXE-1656).
    if exp["contexte"] and t.get("contexte_inline"):
        _run(p, f" · {exp['contexte']}", size=8, color=t["poste_color"])
    elif exp["contexte"]:
        p = _para(cell, after=_px(2), line=t["line"] * 8)
        _run(p, exp["contexte"], size=8, italic=True, color=t["poste_color"])
    for b in exp["bullets"]:
        if b:
            _bullet(
                cell,
                t.get("bullet_prefix", "") + b,
                size=t["fs_bullet"],
                color=t["body"],
                indent=t["bullet_indent"],
                line=t["line"] * t["fs_bullet"],
            )
    if exp["clients"]:
        p = _para(cell, line=t["line"] * t["fs_body"])
        _run(p, f"{st['clients']} {exp['clients']}", size=t["fs_body"], color=t["poste_color"])
    gap = _para(cell)
    _set_exact_height(gap, t["item_gap"])
    if t.get("item_rule") and not last:
        _border(gap, "top", t["item_rule"], 0.75, 0)


def _set_exact_height(p: Any, pt: float) -> None:
    """Paragraphe vide servant d'espace (marge CSS entre deux blocs)."""
    from docx.enum.text import WD_LINE_SPACING
    from docx.shared import Pt

    pf = p.paragraph_format
    pf.line_spacing = Pt(max(pt, 1))
    pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    pf.space_after = Pt(0)
    pf.space_before = Pt(0)
    r = p.add_run("")
    r.font.size = Pt(1)


def _formation_block(cell: Any, form: dict, t: dict, width: float) -> None:
    p = _para(
        cell,
        before=t["form_margin"],
        after=t["form_margin"] or _px(2),
        line=t["line"] * t["fs_ent"],
        keep_next=bool(form.get("mention")),
    )
    _right_tab(p, width)
    _run(p, _form_label(form), size=t["fs_ent"], bold=True, color=t["form_color"])
    date = _as_str(form.get("date"))
    if date:
        _run(p, "\t" + date, size=t["fs_dates"], bold=t["dates_bold"], color=t["dates_color"])
    if form.get("mention"):
        p = _para(cell, after=_px(4), line=t["line"] * t["fs_mention"])
        _run(
            p,
            _as_str(form.get("mention")),
            size=t["fs_mention"],
            italic=True,
            color=t["mention_color"],
        )


def _projet_block(cell: Any, proj: dict, t: dict) -> None:
    if proj.get("nom"):
        p = _para(cell, after=_px(1), line=t["line"] * t["fs_ent"], keep_next=True)
        _run(p, _as_str(proj.get("nom")), size=t["fs_ent"], bold=True, color=t["body"])
    p = _para(cell, after=_px(4), line=t["line"] * t["fs_desc"])
    _run(p, _as_str(proj.get("description")), size=t["fs_desc"], color=t["desc_color"])


def _st_for(cv: dict) -> dict:
    from backend.cv_html_render import AUTRES_TITRE_MAX
    from backend.services.cv_language import resolve_cv_display_lang, template_copy_for_lang

    st = template_copy_for_lang(resolve_cv_display_lang(cv))
    autres = str(cv.get("autres_titre") or "").strip()[:AUTRES_TITRE_MAX]
    if autres:
        st = {**st, "other": autres.upper(), "other_title": autres}
    return st


def _base_theme(template_id: str, opts: dict) -> dict:
    def f(key: str, default: float) -> float:
        try:
            v = float(str(opts.get(key)).replace(",", "."))
            return v if 6 <= v <= 24 else default
        except (TypeError, ValueError):
            return default

    return {
        "header_color": opts.get("header_color") or "#1e2a3a",
        "sidebar_color": opts.get("sidebar_color") or "#f4f4f2",
        "accent": opts.get("accent_color") or "#1e2a3a",
        "sect": opts.get("color_section_title") or "#1e2a3a",
        "body": opts.get("color_body") or "#1a1a1a",
        "heading_font": word_font(opts.get("font") or "Arial"),
        "body_font": word_font(_BODY_FONT[template_id]),
        "fs_name": f("font_size_name", 15),
        "fs_title": f("font_size_title", 10),
        "fs_section": f("font_size_section", 9.5),
        "fs_body": f("font_size_body", 9),
        "fs_bullet": f("font_size_bullet", 9),
        "fs_sb_title": f("font_size_sidebar_title", 8),
        "fs_sb_item": f("font_size_sidebar_item", 8),
        "line": 1.4,
    }


# --- Modèles à bandeau + colonne droite : classic, bold, executive -----------------------------


def _band_theme(template_id: str, b: dict) -> dict:
    t = dict(b)
    t["photo_gap"] = _px(12 if template_id == "classic" else 16)  # gap du flex nom/photo
    a, body, sect = b["accent"], b["body"], b["sect"]
    common = {
        "fs_ent": 9.5,
        "fs_dates": 8.5,
        "fs_mention": 9.5,
        "fs_desc": 8.5,
        "ent_color": body,
        "form_color": body,
        "label_color_poste": "#999999",
        "poste_label_size": b["fs_body"] * 0.9,
        "bullet_indent": _px(8),
        "form_margin": 0,
        "item_gap": _px(6),
        "main_w": _px(594),
        "side_w": _px(200),
    }
    if template_id == "classic":
        t.update(
            common,
            band_pad=(_px(12), _px(16), _px(12), _px(16)),
            name_weight=True,
            name_color=WHITE,
            title_color=WHITE,
            title_italic=False,
            title_bold=True,
            resume_color=WHITE,
            resume_italic=True,
            resume_before=_px(6),
            contact_color=WHITE,
            contact_size=9,
            contact_caps=False,
            contact_spacing=None,
            contact_font=b["heading_font"],
            icon_color=_blend(WHITE, 0.9, b["header_color"]),
            band_bottom=None,
            main_pad=_px(16),
            sect_title=dict(caps=False, spacing=0.38, bottom=(a, 1.5, 1), after=_px(4)),
            side_title_after=_px(10),
            cat=dict(size=b["fs_sb_title"], color=sect, caps=False, bar=None, font=None),
            label_bold=False,
            label_color=body,
            dates_bold=True,
            dates_color=body,
            poste_italic=False,
            poste_bold=False,
            poste_color=body,
            mention_color=body,
            desc_color=body,
            side_pad=(_px(20), _px(12)),
            side_border=None,
            label_color_poste=body,
        )
        t["fs_dates"] = 9.5
    elif template_id == "bold":
        t.update(
            common,
            band_pad=(_px(20), _px(24), _px(16), _px(24)),
            name_weight=True,
            name_color=WHITE,
            title_color=a,
            title_italic=False,
            title_bold=True,
            resume_color=_blend(WHITE, 0.88, b["header_color"]),
            resume_italic=False,
            resume_before=_px(10),
            contact_color=_blend(WHITE, 0.75, b["header_color"]),
            contact_size=8.5,
            contact_caps=True,
            contact_spacing=0.34,
            contact_font=None,
            icon_color=a,
            band_bottom=(a, 3),
            main_pad=_px(18),
            sect_title=dict(caps=True, spacing=0.38, left_bar=(a, 3, 6), after=_px(6)),
            side_title_after=_px(8),
            cat=dict(size=8.5, color=sect, caps=True, bar=(a, 2.25, 4.5), font=None),
            label_bold=True,
            label_color="#999999",
            ent_color=sect,
            dates_bold=True,
            dates_color=a,
            poste_italic=False,
            poste_bold=True,
            poste_color="#64748B",
            mention_color="#64748B",
            desc_color="#64748B",
            form_margin=9.5,
            item_rule="#F1F5F9",
            item_gap=_px(6),
            side_pad=(_px(18), _px(12)),
            side_border=None,
        )
    else:  # executive
        t.update(
            common,
            band_pad=(_px(18), _px(22), _px(14), _px(22)),
            name_weight=True,
            name_color=WHITE,
            title_color=WHITE,
            title_italic=True,
            title_bold=False,
            resume_color=_blend(WHITE, 0.9, b["header_color"]),
            resume_italic=True,
            resume_before=_px(8),
            contact_color=_blend(WHITE, 0.85, b["header_color"]),
            contact_size=8.5,
            contact_caps=False,
            contact_spacing=0.26,
            contact_font=None,
            icon_color=a,
            band_bottom=(a, 2.25),
            main_pad=_px(20),
            sect_title=dict(caps=True, spacing=0.57, bottom=(a, 1.1, 2), after=_px(6)),
            side_title_after=_px(8),
            cat=dict(size=9, color=a, caps=False, bar=None, font=b["heading_font"], spacing=0.36),
            label_bold=False,
            label_color="#999999",
            dates_bold=True,
            dates_color=a,
            poste_italic=True,
            poste_bold=False,
            poste_color="#555555",
            mention_color="#555555",
            desc_color="#555555",
            item_gap=_px(8),
            side_pad=(_px(18), _px(12)),
            side_border=(a, 1.1),
            fs_sb_item=8.5,
            item_color="#333333",
        )
    t.setdefault("item_color", body)
    return t


def _band_header(cell: Any, d: dict, t: dict) -> None:
    """Bandeau pleine largeur : nom - titre, profil, contact."""
    _cell_margins(cell, t["band_pad"])
    _set_cell_shading(cell, t["header_color"])
    if t["band_bottom"]:
        _cell_border(cell, "bottom", t["band_bottom"][0], t["band_bottom"][1])
    p = _para(cell, line=t["fs_name"] * 1.2)
    text_runs = []
    if d.get("photo"):
        png, size = d["photo"]
        add_photo_run(p, png, size, size)
        # Espace du flex (gap) : une espace minuscule élargie de l'écart voulu.
        _run(p, " ", size=1, spacing=t["photo_gap"])
    text_runs.append(
        _run(p, d["name"], size=t["fs_name"], bold=True, color=t["name_color"], heading_font=True)
    )
    if d["titre"]:
        text_runs.append(
            _run(p, " - ", size=t["fs_name"], color=t["name_color"], heading_font=True)
        )
        text_runs.append(
            _run(
                p,
                d["titre"],
                size=t["fs_title"],
                bold=t["title_bold"],
                italic=t["title_italic"],
                color=t["title_color"],
                heading_font=True,
            )
        )
    if d.get("photo"):
        # align-items: center : le nom monte au milieu de la photo (texte posé sur sa base).
        _raise_runs(text_runs, d["photo"][1] / 2 - t["fs_name"] * 0.35)
    if d["resume"]:
        p = _para(cell, before=t["resume_before"], align="justify", line=t["fs_body"] * 1.35)
        _run(
            p,
            d["resume"],
            size=t["fs_body"],
            italic=t["resume_italic"],
            color=t["resume_color"],
        )
    parts = [("✆", d["telephone"]), ("✉", d["email"]), ("◉", d["linkedin"])]
    parts = [(i, v) for i, v in parts if v]
    if parts:
        p = _para(cell, before=t["resume_before"], align="center", line=t["contact_size"] * 1.4)
        for n, (icon, value) in enumerate(parts):
            if n:
                _run(p, "    ", size=t["contact_size"])
            _run(p, icon + " ", size=t["contact_size"], color=t["icon_color"])
            _run(
                p,
                value,
                size=t["contact_size"],
                color=t["contact_color"],
                caps=t["contact_caps"],
                spacing=t["contact_spacing"],
                heading_font=bool(t["contact_font"]),
            )
    _clean_cell(cell)


def _band_section_title(cell: Any, text: str, t: dict, *, after: float, before: float) -> None:
    s = t["sect_title"]
    _heading(
        cell,
        text,
        size=t["fs_section"],
        color=t["sect"],
        heading_font=True,
        caps=s["caps"],
        spacing=s["spacing"],
        before=before,
        after=after,
        bottom=s.get("bottom"),
        left_bar=s.get("left_bar"),
    )


def _build_band(doc: Any, template_id: str, d: dict, st: dict, b: dict) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    t = _band_theme(template_id, b)
    top = _px(16)
    section = _page_setup(doc, left=0, right=0, top=top, bottom=_px(16))
    # Colonne droite teintée sur toute la hauteur de chaque page (comme le PDF) ; page 1 :
    # la marge haute prend la couleur du bandeau.
    rects = [(t["main_w"], 0, t["side_w"] + 1, A4_H_PT, t["sidebar_color"])]
    if t["side_border"]:
        rects.append((t["main_w"], 0, t["side_border"][1], A4_H_PT, t["side_border"][0]))
    section.different_first_page_header_footer = True
    _page_rects(section.header, rects, first_id=900)
    _page_rects(
        section.first_page_header,
        [*rects, (0, 0, A4_W_PT, top + 1, t["header_color"])],
        first_id=910,
    )
    pt, pr, pb, pl = t["band_pad"]
    t["band_pad"] = (max(1.5, pt - top), pr, pb, pl)

    pad = t["main_pad"]
    side_pad = t["side_pad"]
    # Bandeau et corps dans deux tableaux : une ligne de tableau précédée d'une autre ne
    # se coupe pas en bas de page dans Word, le corps partirait en entier page 2.
    band = _table(doc, [A4_W_PT], [t["band_pad"]])
    _band_header(band.rows[0].cells[0], d, t)
    sep = _para(doc)
    _set_exact_height(sep, 1)
    sep_shd = OxmlElement("w:shd")
    sep_shd.set(qn("w:val"), "clear")
    sep_shd.set(qn("w:fill"), _hex6(t["header_color"]))
    sep._p.get_or_add_pPr().append(sep_shd)
    table = _table(
        doc,
        [t["main_w"], t["side_w"]],
        [(_px(4), pad, _px(8), pad), (0, side_pad[1], _px(4), side_pad[1])],
    )
    main, side = table.rows[0].cells
    inner = t["main_w"] - 2 * pad

    first = True
    if d["experiences"]:
        _band_section_title(main, st["experience"], t, after=t["sect_title"]["after"], before=4)
        first = False
        for i, exp in enumerate(d["experiences"]):
            _experience_block(main, exp, st, t, inner, last=i == len(d["experiences"]) - 1)
    if d["formations"]:
        _band_section_title(
            main, st["education"], t, after=t["sect_title"]["after"], before=0 if first else 6
        )
        first = False
        for form in d["formations"]:
            _formation_block(main, form, t, inner)
    if d["projets"]:
        _band_section_title(
            main, st["projects"], t, after=t["sect_title"]["after"], before=0 if first else 8
        )
        for proj in d["projets"]:
            _projet_block(main, proj, t)

    # Colonne droite : compétences (techniques, outils, certifications), langues, autres.
    side_item = dict(size=t["fs_sb_item"], color=t["item_color"])
    line_item = t["fs_sb_item"] * 1.4
    before_section = side_pad[0]

    def side_title(text: str) -> None:
        nonlocal before_section
        _band_section_title(side, text, t, after=t["side_title_after"], before=before_section)
        before_section = side_pad[0]

    def category(text: str) -> None:
        c = t["cat"]
        p = _para(side, after=_px(4), line=c["size"] * 1.4, keep_next=True)
        _run(
            p,
            text,
            size=c["size"],
            bold=True,
            color=c["color"],
            caps=c["caps"],
            heading_font=bool(c.get("font")),
            spacing=c.get("spacing"),
        )
        if c["bar"]:
            _border(p, "left", c["bar"][0], c["bar"][1], c["bar"][2])

    def items(values: list[str]) -> None:
        for v in values:
            p = _para(side, after=_px(1), line=line_item)
            _run(p, v, **side_item)

    skills_title_done = False
    if d["techniques"]:
        side_title(st["skills"])
        skills_title_done = True
        category(st["skills_technical"])
        items(d["techniques"])
    if d["tools"]:
        if skills_title_done:
            _set_exact_height(_para(side), _px(8))
        category(st["tools_software"])
        items(d["tools"])
    if d["certifications"]:
        if skills_title_done or d["tools"]:
            _set_exact_height(_para(side), _px(8))
        category(st["certs_title"])
        items([_cert_label(c) for c in d["certifications"]])
    if d["langues"]:
        side_title(st["languages"])
        items([_lang_label(lg) for lg in d["langues"]])
    if d["autres"]:
        side_title(st["other"])
        items(d["autres"])
    _clean_cell(main)
    _clean_cell(side)


# --- Modèles à colonne gauche pleine hauteur : modern, creative ---------------------------------


def _left_theme(template_id: str, b: dict) -> dict:
    t = dict(b)
    sb, a, body = b["sidebar_color"], b["accent"], b["body"]
    t.update(
        main_w=_px(594),
        side_w=_px(200),
        fs_dates=8.5,
        poste_label_size=b["fs_body"] * 0.9,
        bullet_indent=_px(8),
        form_margin=9,
        item_rule=None,
    )
    if template_id == "modern":
        t.update(
            fs_ent=9,
            fs_mention=8.5,
            fs_desc=9,
            title_italic=False,
            side_title_color=_blend(WHITE, 0.94, sb),
            side_title_caps=False,
            side_title_rule=_blend("#BAE6FD", 0.35, sb),
            side_item_color=WHITE,
            contact_rule=None,
            main_title=dict(caps=False, rule=(a, 1.5, 1)),
            resume_color=body,
            label_bold=False,
            label_color="#666666",
            label_color_poste="#666666",
            poste_label_size=b["fs_body"],
            ent_color=body,
            form_color=body,
            dates_bold=True,
            dates_color=body,
            poste_italic=False,
            poste_bold=False,
            poste_color="#555555",
            mention_color="#555555",
            desc_color=body,
            item_gap=_px(6),
            tools_title="tools",
            certs_title="certs",
        )
    else:  # creative
        t.update(
            fs_ent=9.5,
            fs_mention=8.5,
            fs_desc=8.5,
            fs_bullet=8.5,
            title_italic=True,
            side_title_color=a,
            side_title_caps=True,
            side_title_rule=_blend(WHITE, 0.28, sb),
            side_item_color=_blend(WHITE, 0.92, sb),
            contact_rule=_blend(WHITE, 0.2, sb),
            main_title=dict(caps=True, rule=(a, 1.5, 2)),
            resume_color="#555555",
            label_bold=True,
            label_color="#999999",
            label_color_poste="#999999",
            ent_color=body,
            form_color=body,
            dates_bold=True,
            dates_color=sb,
            poste_italic=False,
            poste_bold=False,
            poste_color="#666666",
            mention_color="#666666",
            desc_color="#666666",
            item_gap=_px(7),
            bullet_indent=_px(10),
            # Le PDF affiche la puce ▸ (CSS) suivie du « - » écrit dans le HTML.
            bullet_prefix="- ",
            tools_title="tools",
            certs_title="certs",
        )
    return t


def _build_left(doc: Any, template_id: str, d: dict, st: dict, b: dict) -> None:
    t = _left_theme(template_id, b)
    section = _page_setup(doc, left=0, right=0, top=_px(16), bottom=_px(16))
    _page_rects(section.header, [(0, 0, t["side_w"], A4_H_PT, t["sidebar_color"])], first_id=900)
    table = _table(
        doc,
        [t["side_w"], t["main_w"]],
        [(_px(4), _px(14), _px(4), _px(14)), (0, _px(18), 0, _px(18))],
    )
    side, main = table.rows[0].cells
    side_inner_rule = _blend(WHITE, 0.2, t["sidebar_color"])

    if d.get("photo"):
        png, size = d["photo"]
        add_photo_run(_para(side, align="center", after=_px(10)), png, size, size)
    # Identité centrée, filet sous le bloc.
    p = _para(side, align="center", line=t["fs_name"] * 1.2)
    _run(p, d["name"], size=t["fs_name"], bold=True, color=WHITE, heading_font=True)
    if d["titre"]:
        p = _para(side, align="center", before=3, line=t["fs_title"] * 1.3)
        _run(p, d["titre"], size=t["fs_title"], italic=t["title_italic"], color=WHITE)
    _border(p, "bottom", side_inner_rule, 0.75, 7)

    def side_title(text: str, before: float) -> None:
        _heading(
            side,
            text,
            size=t["fs_sb_title"],
            color=t["side_title_color"],
            heading_font=True,
            caps=t["side_title_caps"],
            spacing=0.64,
            before=before,
            after=_px(6),
            bottom=(t["side_title_rule"], 0.75, 1),
        )

    def items(values: list[str], *, last_rule: str | None = None) -> None:
        p = None
        for v in values:
            p = _para(side, after=_px(2), line=t["fs_sb_item"] * 1.4)
            _run(p, v, size=t["fs_sb_item"], color=t["side_item_color"])
        if p is not None and last_rule:
            _border(p, "bottom", last_rule, 0.75, 7)

    contact = [v for v in (d["telephone"], d["email"], d["linkedin"]) if v]
    if contact:
        side_title(st["contact"], 18 if t["contact_rule"] else 10.5)
        items(contact, last_rule=t["contact_rule"])
    if d["techniques"]:
        side_title(st["skills"], 7.5)
        items(d["techniques"])
    if d["tools"]:
        side_title(st["tools"], 6)
        items(d["tools"])
    if d["certifications"]:
        side_title(st["certs"], 6)
        items([_cert_label(c) for c in d["certifications"]])
    if d["langues"]:
        side_title(st["languages"], 6)
        items([_lang_label(lg) for lg in d["langues"]])
    if d["autres"]:
        side_title(st["other"], 6)
        items(d["autres"])

    inner = t["main_w"] - 2 * _px(18)
    mt = t["main_title"]

    def main_title(text: str, before: float) -> None:
        _heading(
            main,
            text,
            size=t["fs_section"],
            color=t["sect"],
            heading_font=True,
            caps=mt["caps"],
            spacing=0.38,
            before=before,
            after=_px(6),
            bottom=mt["rule"],
        )

    before = 0.0
    if d["resume"]:
        main_title(st["profile"], before)
        p = _para(main, align="justify", line=t["fs_body"] * 1.4)
        _run(p, d["resume"], size=t["fs_body"], italic=True, color=t["resume_color"])
        before = 7.5
    if d["experiences"]:
        main_title(st["experience"], before)
        for i, exp in enumerate(d["experiences"]):
            _experience_block(main, exp, st, t, inner, last=i == len(d["experiences"]) - 1)
        before = 3
    if d["formations"]:
        main_title(st["education"], before)
        for form in d["formations"]:
            _formation_block(main, form, t, inner)
        before = 3
    if d["projets"]:
        main_title(st["projects"], before)
        for proj in d["projets"]:
            _projet_block(main, proj, t)
    _clean_cell(side)
    _clean_cell(main)


# --- Modèles une colonne : elegant, minimal -----------------------------------------------------


def _build_elegant(doc: Any, d: dict, st: dict, b: dict) -> None:
    t = dict(b)
    a, sect, body = b["accent"], b["sect"], b["body"]
    pad = _px(30)
    _page_setup(doc, left=pad, right=pad, top=_px(22), bottom=_px(16))
    width = A4_W_PT - 2 * pad
    t.update(
        fs_ent=9.5,
        fs_dates=8.5,
        fs_mention=8.5,
        fs_desc=8.5,
        label_bold=True,
        label_color="#999999",
        label_color_poste="#999999",
        poste_label_size=b["fs_body"] * 0.9,
        contexte_inline=True,
        ent_color="#1A202C",
        form_color="#2D3748",
        dates_bold=False,
        dates_color=a,
        poste_italic=True,
        poste_bold=False,
        poste_color="#718096",
        mention_color="#718096",
        desc_color="#718096",
        bullet_indent=_px(10),
        form_margin=0,
        item_gap=_px(6),
        body="#2D3748" if body.upper() == "#1A1A1A" else body,
    )
    header_bg = t["header_color"]
    if d.get("photo"):
        png, size = d["photo"]
        add_photo_run(_para(doc, align="center", after=_px(8)), png, size, size)
    p = _para(doc, align="center", line=t["fs_name"] * 1.2)
    _run(p, d["name"], size=t["fs_name"], bold=True, color=sect, heading_font=True, spacing=0.6)
    if d["titre"]:
        p = _para(doc, align="center", before=3, line=t["fs_title"] * 1.3)
        _run(p, d["titre"], size=t["fs_title"], italic=True, color="#718096", heading_font=True)
    contact = [v for v in (d["telephone"], d["email"], d["linkedin"]) if v]
    p = _para(doc, align="center", before=6, after=0, left=-pad, right=-pad, line=12)
    for i, v in enumerate(contact):
        if i:
            _run(p, "     ·     ", size=8.5, color="#CBD5E0")
        _run(p, v, size=8.5, color="#718096", spacing=0.17)
    # Filet pleine largeur sous l'en-tête (12 px sous le contact).
    _border(p, "bottom", "#E2E8F0", 0.75, 12)
    if _hex6(header_bg) != "FFFFFF":
        for par in doc.paragraphs:
            from docx.oxml import OxmlElement
            from docx.oxml.ns import qn

            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), _hex6(header_bg))
            par._p.get_or_add_pPr().append(shd)

    sections: list[tuple[str, Any]] = []
    if d["resume"]:
        sections.append(("profile_title", "resume"))
    if d["experiences"]:
        sections.append(("experience_title", "exp"))
    if d["formations"]:
        sections.append(("education_title", "form"))
    if d["techniques"] or d["tools"]:
        sections.append(("skills_title", "skills"))
    if d["certifications"]:
        sections.append(("certs_title", "certs"))
    if d["langues"]:
        sections.append(("languages_title", "langs"))
    if d["projets"]:
        sections.append(("projects_title", "proj"))

    for n, (label, kind) in enumerate(sections):
        _heading(
            doc,
            st[label],
            size=t["fs_section"],
            color=sect,
            heading_font=True,
            caps=True,
            spacing=0.57,
            before=6 + (12 if n == 0 else 0),
            after=_px(6),
        )
        last_p = None
        if kind == "resume":
            last_p = _para(doc, align="justify", line=t["fs_body"] * 1.4)
            _run(last_p, d["resume"], size=t["fs_body"], italic=True, color="#4A5568")
        elif kind == "exp":
            for i, exp in enumerate(d["experiences"]):
                _experience_block(doc, exp, st, t, width, last=i == len(d["experiences"]) - 1)
            last_p = doc.paragraphs[-1]
        elif kind == "form":
            for form in d["formations"]:
                _formation_block(doc, form, t, width)
            last_p = doc.paragraphs[-1]
        elif kind == "skills":
            # Pastilles : fond gris clair ; coins arrondis impossibles en Word.
            last_p = _para(doc, line=_px(20), after=2)
            pills = [(v, "#EDF2F7") for v in d["techniques"]] + [(v, "#E2E8F0") for v in d["tools"]]
            for i, (v, bg) in enumerate(pills):
                if i:
                    _run(last_p, "  ", size=8)
                _run(last_p, f"  {v}  ", size=8, color="#2D3748", shade=bg)
        elif kind in ("certs", "langs"):
            values = (
                [_cert_label(c) for c in d["certifications"]]
                if kind == "certs"
                else [_lang_label(lg) for lg in d["langues"]]
            )
            for v in values:
                last_p = _para(doc, after=_px(2), line=8.5 * 1.4)
                _run(last_p, v, size=8.5, color="#2D3748")
        elif kind == "proj":
            for proj in d["projets"]:
                if proj.get("nom"):
                    p = _para(doc, after=_px(1), line=9 * 1.4, keep_next=True)
                    _run(p, _as_str(proj.get("nom")), size=9, bold=True, color="#2D3748")
                last_p = _para(doc, after=_px(4), line=8.5 * 1.4)
                _run(last_p, _as_str(proj.get("description")), size=8.5, color="#718096")
        if last_p is not None and n < len(sections) - 1:
            _border(last_p, "bottom", "#EDF2F7", 0.75, 6)


def _build_minimal(doc: Any, d: dict, st: dict, b: dict) -> None:
    t = dict(b)
    sect, body = b["sect"], b["body"]
    pad = _px(28)
    _page_setup(doc, left=pad, right=pad, top=_px(18), bottom=_px(16))
    width = A4_W_PT - 2 * pad
    header_bg = t["header_color"]

    header_ps = []
    p = _para(doc, line=t["fs_name"] * 1.2)
    _run(p, d["name"], size=t["fs_name"], bold=True, color=sect, heading_font=True)
    header_ps.append(p)
    if d["titre"]:
        p = _para(doc, before=1.5, line=t["fs_title"] * 1.3)
        _run(p, d["titre"], size=t["fs_title"], color="#555555")
        header_ps.append(p)
    contact = [v for v in (d["telephone"], d["email"], d["linkedin"]) if v]
    if contact:
        p = _para(doc, before=3, line=t["fs_body"] * 1.4)
        _run(p, " · ".join(contact), size=t["fs_body"], color="#666666")
        header_ps.append(p)
    if _hex6(header_bg) != "FFFFFF":
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn

        for par in header_ps:
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), _hex6(header_bg))
            par._p.get_or_add_pPr().append(shd)

    def title(label: str, before: float) -> None:
        _heading(
            doc,
            st[label],
            size=t["fs_section"],
            color=sect,
            heading_font=True,
            spacing=0.19,
            before=before,
            after=_px(4),
            bottom=("#D1D5DB", 0.75, 2),
        )

    def line_para(runs: list[tuple[str, dict]], after: float = _px(2)) -> Any:
        p = _para(doc, after=after, line=8.5 * 1.4)
        for text, fmt in runs:
            _run(p, text, size=8.5, **fmt)
        return p

    before = _px(6) + 4.5
    if d["resume"]:
        title("profile_title", before)
        p = _para(doc, align="justify", line=t["fs_body"] * 1.4)
        _run(p, d["resume"], size=t["fs_body"], italic=True, color=body)
        before = _px(14)
    if d["experiences"]:
        title("experience_title", before)
        for exp in d["experiences"]:
            p = _para(doc, after=_px(1), line=t["fs_body"] * 1.4, keep_next=True)
            _right_tab(p, width)
            _run(p, st["organization"], size=t["fs_body"] * 0.9, color="#888888")
            _run(p, exp["entreprise"], size=t["fs_body"], bold=True, color=body)
            if exp["poste"]:
                _run(p, " - ", size=t["fs_body"], color=body)
                _run(p, st["function"], size=t["fs_body"] * 0.9, color="#888888")
                _run(p, exp["poste"], size=t["fs_body"], color="#555555")
            dates = _exp_dates(exp, with_lieu=False)
            if dates:
                _run(p, "\t" + dates, size=8.5, bold=True, color="#444444")
            if exp["contexte"]:
                line_para([(exp["contexte"], {"italic": True, "color": "#666666"})])
            for bl in exp["bullets"]:
                if bl:
                    _bullet(
                        doc,
                        bl,
                        size=t["fs_bullet"],
                        color=body,
                        indent=_px(8),
                        line=t["fs_bullet"] * 1.4,
                    )
            if exp["clients"]:
                line_para([(f"{st['clients']} {exp['clients']}", {"color": "#555555"})])
            gap = _para(doc)
            _set_exact_height(gap, _px(6))
        before = _px(4)
    if d["formations"]:
        title("education_title", before)
        for form in d["formations"]:
            p = _para(doc, line=t["fs_body"] * 1.4, keep_next=bool(form.get("mention")))
            _right_tab(p, width)
            _run(p, _form_label(form), size=t["fs_body"], bold=True, color=body)
            if form.get("date"):
                _run(p, "\t" + _as_str(form.get("date")), size=8.5, bold=True, color="#444444")
            if form.get("mention"):
                line_para([(_as_str(form.get("mention")), {"italic": True, "color": "#555555"})])
        before = _px(10)
    if d["techniques"]:
        title("skills_title", before)
        line_para([(", ".join(d["techniques"]), {"color": "#333333"})])
        if d["tools"]:
            line_para(
                [
                    ("Outils :", {"bold": True, "color": "#333333"}),
                    (" " + ", ".join(d["tools"]), {"color": "#333333"}),
                ]
            )
        before = _px(10)
    if d["certifications"]:
        title("certs_title", before)
        for c in d["certifications"]:
            line_para([(_cert_label(c), {"color": body})], after=_px(1))
        before = _px(10)
    if d["langues"]:
        title("languages_title", before)
        text = ", ".join(
            f"{_as_str(lg.get('langue'))} ({_as_str(lg.get('niveau'))})" for lg in d["langues"]
        )
        line_para([(text, {"color": "#333333"})])
        before = _px(10)
    if d["projets"]:
        title("projects_title", before)
        for proj in d["projets"]:
            line_para(
                [
                    (_as_str(proj.get("nom")), {"bold": True, "color": body}),
                    (" - ", {"color": body}),
                    (_as_str(proj.get("description")), {"color": "#555555"}),
                ],
                after=_px(3),
            )
        before = _px(10)
    if d["autres"]:
        title("other_title", before)
        line_para([(", ".join(d["autres"]), {"color": "#333333"})])


# Ordre des enfants imposé par le schéma OOXML (Word refuse parfois un ordre libre).
_CHILD_ORDER = {
    "pPr": "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr "
    "suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct "
    "topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind "
    "contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment "
    "textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange",
    "rPr": "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss "
    "imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs "
    "highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish",
    "tcPr": "cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection "
    "tcFitText vAlign hideMark",
    "tblPr": "tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize "
    "tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook",
}
_CHILD_RANK = {k: {n: i for i, n in enumerate(v.split())} for k, v in _CHILD_ORDER.items()}


def _normalize_order(root: Any) -> None:
    from docx.oxml.ns import qn

    for local, rank in _CHILD_RANK.items():
        for el in root.iter(qn(f"w:{local}")):
            el[:] = sorted(el, key=lambda c: rank.get(c.tag.rsplit("}", 1)[-1], 99))


# --- Photo -------------------------------------------------------------------------------------


def _raise_runs(runs: list, pt: float) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    for r in runs:
        pos = OxmlElement("w:position")
        pos.set(qn("w:val"), str(round(pt * 2)))
        r._r.get_or_add_rPr().append(pos)


def _template_photo(
    template_id: str, opts: dict, b: dict, photo: bytes | None
) -> tuple[bytes, float] | None:
    """(PNG rond, côté en pt) comme dans le PDF, ou None (pas de photo ou option désactivée)."""
    if not photo or not opts.get("show_photo", True) or template_id not in _PHOTO_BORDER:
        return None
    size = _PHOTO_FALLBACK_PX[template_id]
    try:
        raw = float(str(opts.get("photo_size")).replace(",", "."))
        if 40 <= raw <= 160:
            size = round(raw)
    except (TypeError, ValueError):
        pass
    width, color = _PHOTO_BORDER[template_id]
    png = framed_photo_png(
        photo,
        _px(size),
        _px(size),
        circle=True,
        border=(_px(width), b["accent"] if color == "accent" else color),
    )
    return (png, _px(size)) if png else None


# --- Point d'entrée ----------------------------------------------------------------------------


def build_template_docx(
    cv: dict,
    template_id: str,
    template_options: dict | None,
    selection_a4: dict | None,
    title: str | None,
    photo: bytes | None = None,
) -> bytes:
    """DOCX du modèle classique ``template_id`` (doit être dans TEMPLATE_IDS).

    ``photo`` : octets de la photo de l'utilisateur, affichée si l'option du modèle l'active.
    """
    from docx import Document

    from backend.template_registry import resolve_options

    opts = resolve_options(template_id, template_options)
    b = _base_theme(template_id, opts)
    d = _display_data(cv, selection_a4)
    d["photo"] = _template_photo(template_id, opts, b, photo)
    st = _st_for(cv)

    doc = Document()
    # Mode Word 2013+ : le retrait du tableau se mesure depuis son bord (et non depuis le texte
    # de la cellule), sinon les colonnes débordent de la page à gauche.
    from docx.oxml.ns import qn

    for setting in doc.settings.element.iter(qn("w:compatSetting")):
        if setting.get(qn("w:name")) == "compatibilityMode":
            setting.set(qn("w:val"), "15")
    _setup_styles(
        doc, body_font=b["body_font"], heading_font=b["heading_font"], heading_color=b["sect"]
    )
    _set_core_properties(doc, cv, title)
    from docx.enum.style import WD_STYLE_TYPE

    doc.styles.add_style(HEADING_RUN_STYLE, WD_STYLE_TYPE.CHARACTER).font.name = b["heading_font"]
    _setup_bullets(
        doc,
        "▸" if template_id == "creative" else "-",
        b["accent"] if template_id in ("creative", "elegant") else b["body"],
        b["body_font"],
    )

    if template_id in ("classic", "bold", "executive"):
        _build_band(doc, template_id, d, st, b)
    elif template_id in ("modern", "creative"):
        _build_left(doc, template_id, d, st, b)
    elif template_id == "elegant":
        _build_elegant(doc, d, st, b)
    else:
        _build_minimal(doc, d, st, b)

    # « Paragraphe solidaire du suivant » dans une cellule empêche Word de couper la ligne du
    # tableau en bas de page (tout le corps partirait page 2) : désactivé dans les colonnes.
    for table in doc.tables:
        for cell in table._cells:
            for par in cell.paragraphs:
                par.paragraph_format.keep_with_next = False
                par.paragraph_format.keep_together = False

    # Le corps doit finir par un paragraphe : on le réduit pour éviter une page blanche.
    body = doc.element.body
    last = body[-2] if len(body) > 1 else None
    if last is not None and last.tag.endswith("}tbl"):
        p = doc.add_paragraph()
        _set_exact_height(p, 1)

    for part in doc.part.package.iter_parts():
        if hasattr(part, "element"):
            _normalize_order(part.element)

    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()
