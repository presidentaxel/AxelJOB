"""Supprime le compte Auth et toutes les données de cet utilisateur seulement.

Ordre : lignes en base, fichiers Storage, client Stripe, puis l'utilisateur Auth
en dernier. Si une ligne ou un fichier ne part pas, Auth n'est pas supprimé :
la personne peut relancer la suppression.

Conservé hors de chez nous : les factures Stripe (obligation comptable de 10 ans,
article L123-22 du Code de commerce). Supprimer le client Stripe ne les efface pas.
"""

from __future__ import annotations

import logging
import re

from fastapi import HTTPException

logger = logging.getLogger(__name__)

_USER_ID = re.compile(r"^[0-9a-fA-F-]{32,36}$")

# Toutes les tables qui portent des données d'un utilisateur : (table, colonne, SQL).
# Chaque requête filtre l'identifiant du JWT. Aucune n'est globale.
# user_referrals : une ligne par utilisateur (son code partenaire BDE). Ce n'est
# pas un lien de parrainage entre comptes : la supprimer ne touche aucun autre compte.
OWNED_ROW_DELETES: tuple[tuple[str, str, str], ...] = (
    ("cv_base", "id", "DELETE FROM public.cv_base WHERE id = %s"),
    ("applications", "user_id", "DELETE FROM public.applications WHERE user_id = %s"),
    ("user_plans", "user_id", "DELETE FROM public.user_plans WHERE user_id = %s"),
    ("gemini_usage", "user_id", "DELETE FROM public.gemini_usage WHERE user_id = %s"),
    ("cv_templates", "owner_user_id", "DELETE FROM public.cv_templates WHERE owner_user_id = %s"),
    ("user_sign_ins", "user_id", "DELETE FROM public.user_sign_ins WHERE user_id = %s::uuid"),
    (
        "analytics_opt_outs",
        "user_id",
        "DELETE FROM public.analytics_opt_outs WHERE user_id = %s::uuid",
    ),
    ("events", "user_id", "DELETE FROM public.events WHERE user_id = %s"),
    ("gemini_usage_log", "user_id", "DELETE FROM public.gemini_usage_log WHERE user_id = %s"),
    ("user_referrals", "user_id", "DELETE FROM public.user_referrals WHERE user_id = %s"),
    ("promo_redemptions", "user_id", "DELETE FROM public.promo_redemptions WHERE user_id = %s"),
    (
        "inactivity_reminder_sends",
        "user_id",
        "DELETE FROM public.inactivity_reminder_sends WHERE user_id = %s",
    ),
)

# Les templates d'autres comptes partagés avec cet utilisateur : on retire seulement son id.
SHARED_TEMPLATE_UNSHARE = (
    "UPDATE public.cv_templates"
    " SET allowed_user_ids = array(SELECT x FROM unnest(allowed_user_ids) x"
    " WHERE lower(x) <> lower(%s))"
    " WHERE EXISTS (SELECT 1 FROM unnest(allowed_user_ids) x WHERE lower(x) = lower(%s))"
)

# Buckets Storage rangés par dossier « {user_id}/... ».
OWNED_BUCKETS: tuple[str, ...] = ("cv_photos", "application_docs")

_UNAVAILABLE = "Suppression du compte indisponible pour le moment. Réessaie plus tard."


_ACTIVE_SUBSCRIPTION = frozenset({"active", "trialing"})


def subscription_is_active(status: str | None) -> bool:
    """Un abonnement Stripe encore facturable (actif ou essai)."""
    return (status or "").strip().lower() in _ACTIVE_SUBSCRIPTION


def assert_subscription_cancel_confirmed(status: str | None, confirmed: bool) -> None:
    """Refuse la suppression tant que l'abonnement actif n'est pas explicitement annulé."""
    if subscription_is_active(status) and not confirmed:
        raise HTTPException(
            status_code=400,
            detail="Confirme l'annulation de l'abonnement avant de supprimer le compte.",
        )


def owned_delete_params(user_id: str) -> list[tuple[str, tuple[str, ...]]]:
    """SQL paramétré limité à user_id. Refuse un id vide ou le profil local « default »."""
    uid = (user_id or "").strip()
    if uid == "default" or not _USER_ID.fullmatch(uid):
        raise HTTPException(status_code=400, detail="Connecte-toi pour supprimer ton compte.")
    return [(sql, (uid,)) for _table, _column, sql in OWNED_ROW_DELETES]


def _missing_table(exc: Exception) -> bool:
    """Table absente dans cet environnement : rien à supprimer."""
    text = str(exc)
    return getattr(exc, "sqlstate", None) == "42P01" or "PGRST205" in text


def _delete_rows(user_id: str) -> list[str]:
    """Supprime les lignes du compte. Retourne les tables en échec."""
    from backend.db import _get_supabase
    from backend.supabase_pg import get_pool

    failed: list[str] = []
    statements = owned_delete_params(user_id)
    pool = get_pool()
    if pool:
        named = [
            *zip([t for t, _c, _s in OWNED_ROW_DELETES], statements, strict=True),
            ("cv_templates_shared", (SHARED_TEMPLATE_UNSHARE, (user_id, user_id))),
        ]
        with pool.connection() as conn:
            for table, (sql, params) in named:
                try:
                    with conn.transaction():
                        with conn.cursor() as cur:
                            cur.execute(sql, params)
                except Exception as exc:
                    if not _missing_table(exc):
                        logger.warning("account delete %s failed: %s", table, type(exc).__name__)
                        failed.append(table)
        return failed
    sb = _get_supabase()
    if not sb:
        return ["supabase"]
    for table, column, _sql in OWNED_ROW_DELETES:
        try:
            sb.table(table).delete().eq(column, user_id).execute()
        except Exception as exc:
            if not _missing_table(exc):
                logger.warning("account delete rest %s failed: %s", table, type(exc).__name__)
                failed.append(table)
    try:
        rows = (
            sb.table("cv_templates")
            .select("id, allowed_user_ids")
            .contains("allowed_user_ids", [user_id])
            .execute()
            .data
            or []
        )
        for row in rows:
            kept = [x for x in row.get("allowed_user_ids") or [] if x.lower() != user_id.lower()]
            sb.table("cv_templates").update({"allowed_user_ids": kept}).eq(
                "id", row["id"]
            ).execute()
    except Exception as exc:
        if not _missing_table(exc):
            logger.warning("account delete rest cv_templates_shared failed: %s", type(exc).__name__)
            failed.append("cv_templates_shared")
    return failed


def _list_files(bucket, folder: str) -> list[str]:
    """Tous les fichiers sous folder (sous-dossiers compris), par pages de 1000."""
    paths: list[str] = []
    offset = 0
    while True:
        items = bucket.list(folder, {"limit": 1000, "offset": offset}) or []
        for item in items:
            path = f"{folder}/{item['name']}"
            # Un dossier n'a pas d'id dans la réponse Storage.
            if item.get("id"):
                paths.append(path)
            else:
                paths.extend(_list_files(bucket, path))
        if len(items) < 1000:
            return paths
        offset += 1000


def _delete_files(sb, user_id: str) -> list[str]:
    """Supprime les fichiers du dossier {user_id}/ dans chaque bucket. Retourne les échecs."""
    failed: list[str] = []
    for name in OWNED_BUCKETS:
        try:
            bucket = sb.storage.from_(name)
            paths = _list_files(bucket, user_id)
            for start in range(0, len(paths), 100):
                bucket.remove(paths[start : start + 100])
        except Exception as exc:
            if "not found" in str(exc).lower():
                continue
            logger.warning("account delete bucket %s failed: %s", name, type(exc).__name__)
            failed.append(name)
    return failed


def _delete_stripe_customer(customer_id: str | None) -> None:
    """Supprime le client Stripe. Les factures restent chez Stripe. Un échec ne bloque pas."""
    from backend.config import STRIPE_SECRET_KEY
    from backend.services.billing_notifications import stripe_client

    if not customer_id or not STRIPE_SECRET_KEY:
        return
    try:
        stripe_client(STRIPE_SECRET_KEY).customers.delete(customer_id)
    except Exception as exc:
        logger.warning("account delete stripe customer failed: %s", type(exc).__name__)


def delete_my_account(user_id: str, stripe_customer_id: str | None = None) -> None:
    """Efface lignes, fichiers et client Stripe de ce compte, puis l'utilisateur Auth."""
    owned_delete_params(user_id)
    from backend.db import _get_supabase

    sb = _get_supabase()
    if not sb:
        raise HTTPException(status_code=503, detail=_UNAVAILABLE)
    failed = _delete_rows(user_id) + _delete_files(sb, user_id)
    if failed:
        raise HTTPException(status_code=503, detail=_UNAVAILABLE)
    _delete_stripe_customer(stripe_customer_id)
    try:
        sb.auth.admin.delete_user(user_id)
    except Exception as exc:
        logger.warning("account auth delete failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail=_UNAVAILABLE) from exc
