"""Export RGPD (art. 15 et 20, AXE-1548) : un ZIP avec les données et fichiers de ce compte seulement."""

from __future__ import annotations

import io
import json
import logging
import re
import zipfile
from datetime import datetime, timezone

from fastapi import HTTPException

logger = logging.getLogger(__name__)

_USER_ID = re.compile(r"^[0-9a-fA-F-]{32,36}$")
_PAGE = 1000

# (table, colonne filtrée, clé de la valeur). « anon » = hash du compte utilisé dans events.
# Même liste que la suppression de compte (AXE-1540), plus les tables observées sur l'utilisateur.
OWNED_TABLES: tuple[tuple[str, str, str], ...] = (
    ("cv_base", "id", "uid"),
    ("applications", "user_id", "uid"),
    ("user_plans", "user_id", "uid"),
    ("cv_templates", "owner_user_id", "uid"),
    ("user_sign_ins", "user_id", "uid"),
    ("gemini_usage", "user_id", "uid"),
    ("gemini_usage_log", "user_id", "uid"),
    ("user_referrals", "user_id", "uid"),
    ("promo_redemptions", "user_id", "uid"),
    ("inactivity_reminder_sends", "user_id", "uid"),
    ("support_tickets", "user_id", "uid"),
    ("cgu_acceptances", "user_id", "uid"),
    ("analytics_opt_outs", "user_id", "uid"),
    ("events", "user_id", "anon"),
)

OWNED_BUCKETS: tuple[str, ...] = ("cv_photos", "application_docs")

_AUTH_FIELDS = (
    "id",
    "email",
    "phone",
    "created_at",
    "confirmed_at",
    "last_sign_in_at",
    "user_metadata",
    "app_metadata",
)

_LISEZMOI = """Export de tes données AxeL Job
Généré le {date} (UTC).

compte.json : ton compte de connexion (e-mail, dates, fournisseur).
donnees/<table>.json : chaque ligne enregistrée pour ton compte, table par table.
  cv_base : ton profil CV. applications : tes candidatures, CV adaptés et lettres.
  user_plans : ton offre et ton objectif. cv_templates : tes modèles personnels.
  user_sign_ins : tes dates de connexion. gemini_usage, gemini_usage_log : ton usage de l'IA.
  user_referrals : la provenance de ton inscription. promo_redemptions : tes codes promo.
  inactivity_reminder_sends : les relances envoyées. events : ton activité dans l'app.
  support_tickets : tes messages au support. cgu_acceptances : les CGU acceptées et leur date.
  analytics_opt_outs : ton opposition aux statistiques d'utilisation, si tu l'as demandée.
fichiers/ : les fichiers que tu as déposés ou générés (photo, images, PDF des candidatures).
{erreurs}
Une question : contact@axelproject.fr
"""


def validate_export_user_id(user_id: str) -> str:
    """Refuse un id vide ou le profil local « default » : l'export ne lit qu'un compte réel."""
    uid = (user_id or "").strip()
    if uid == "default" or not _USER_ID.fullmatch(uid):
        raise HTTPException(status_code=400, detail="Connecte-toi pour télécharger tes données.")
    return uid


def _table_rows(sb, table: str, column: str, value: str) -> list[dict]:
    rows: list[dict] = []
    start = 0
    while True:
        batch = (
            sb.table(table).select("*").eq(column, value).range(start, start + _PAGE - 1).execute()
        ).data or []
        rows.extend(batch)
        if len(batch) < _PAGE:
            return rows
        start += _PAGE


def _bucket_files(sb, bucket: str, prefix: str, depth: int = 3) -> list[str]:
    """Chemins des fichiers sous prefix (dossier du compte). Un dossier n'a pas d'id."""
    paths: list[str] = []
    for item in sb.storage.from_(bucket).list(prefix, {"limit": 1000}) or []:
        name = item.get("name")
        if not name:
            continue
        path = f"{prefix}/{name}"
        if item.get("id") is None:
            if depth > 0:
                paths.extend(_bucket_files(sb, bucket, path, depth - 1))
        else:
            paths.append(path)
    return paths


def _auth_account(sb, uid: str) -> dict:
    res = sb.auth.admin.get_user_by_id(uid)
    user = getattr(res, "user", None) or res
    data = user.model_dump(mode="json") if hasattr(user, "model_dump") else dict(user)
    return {k: data.get(k) for k in _AUTH_FIELDS}


def _dump(data) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2, default=str)


def build_account_export_zip(user_id: str) -> bytes:
    """ZIP des données du compte. Chaque lecture filtre sur l'id du JWT ou son dossier Storage."""
    uid = validate_export_user_id(user_id)
    from backend import event_log
    from backend.db import _get_supabase

    sb = _get_supabase()
    if not sb:
        raise HTTPException(
            status_code=503, detail="Export indisponible pour le moment. Réessaie plus tard."
        )
    values = {"uid": uid, "anon": event_log.get_anon_user_id(uid)}
    errors: list[str] = []
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        try:
            zf.writestr("compte.json", _dump(_auth_account(sb, uid)))
        except Exception as exc:
            logger.warning("account export auth skipped: %s", type(exc).__name__)
            errors.append("compte")
        for table, column, key in OWNED_TABLES:
            try:
                rows = _table_rows(sb, table, column, values[key])
            except Exception as exc:
                logger.warning("account export %s skipped: %s", table, type(exc).__name__)
                errors.append(table)
                continue
            zf.writestr(f"donnees/{table}.json", _dump(rows))
        for bucket in OWNED_BUCKETS:
            try:
                for path in _bucket_files(sb, bucket, uid):
                    zf.writestr(
                        f"fichiers/{bucket}/{path}", sb.storage.from_(bucket).download(path)
                    )
            except Exception as exc:
                logger.warning("account export bucket %s skipped: %s", bucket, type(exc).__name__)
                errors.append(bucket)
        note = (
            "\nNon lu (erreur temporaire, relance l'export) : " + ", ".join(errors) + "\n"
            if errors
            else ""
        )
        date = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
        zf.writestr("LISEZMOI.txt", _LISEZMOI.format(date=date, erreurs=note))
    return buf.getvalue()
