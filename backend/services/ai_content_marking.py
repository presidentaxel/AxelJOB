"""
Marquage « contenu généré par IA » des fichiers exportés (art. 50.2 du règlement (UE) 2024/1689).

Seul endroit qui définit la mention. Elle va dans les métadonnées (lisibles par machine),
jamais sur la page : PDF (Creator, Keywords, XMP) et DOCX (propriétés du document).
"""

from __future__ import annotations

import logging
from typing import Any

_log = logging.getLogger(__name__)

AI_CONTENT_MENTION = "AxeL Job - contenu généré ou modifié par IA"

# Code IPTC standard pour un contenu qui mêle données de l'utilisateur et génération IA.
_IPTC_DIGITAL_SOURCE_TYPE = (
    "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia"
)

_XMP_PACKET = f"""<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:pdf="http://ns.adobe.com/pdf/1.3/"
    xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">
   <xmp:CreatorTool>{AI_CONTENT_MENTION}</xmp:CreatorTool>
   <pdf:Keywords>{AI_CONTENT_MENTION}</pdf:Keywords>
   <Iptc4xmpExt:DigitalSourceType>{_IPTC_DIGITAL_SOURCE_TYPE}</Iptc4xmpExt:DigitalSourceType>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>"""


def mark_pdf_bytes(pdf_bytes: bytes) -> bytes:
    """Ajoute la mention IA aux métadonnées d'un PDF (WeasyPrint ou Chromium)."""
    try:
        import pymupdf

        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
            meta = dict(doc.metadata or {})
            meta["creator"] = AI_CONTENT_MENTION
            meta["keywords"] = AI_CONTENT_MENTION
            doc.set_metadata(meta)
            doc.set_xml_metadata(_XMP_PACKET)
            return doc.tobytes()
    except Exception:
        # Ne jamais casser un export pour une métadonnée : on rend le PDF tel quel.
        _log.warning("Marquage IA du PDF impossible, export non marqué.", exc_info=True)
        return pdf_bytes


def mark_docx_properties(props: Any) -> None:
    """Ajoute la mention IA aux propriétés d'un DOCX (``doc.core_properties``)."""
    props.keywords = AI_CONTENT_MENTION
    props.comments = AI_CONTENT_MENTION
