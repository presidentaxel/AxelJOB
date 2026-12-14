"""La version des CGU enregistrée à l'inscription suit la date des CGU publiées (AXE-1543)."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MONTHS = {
    m: i
    for i, m in enumerate(
        "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(),
        start=1,
    )
}


def _published_cgu_version() -> str:
    html = (ROOT / "frontend/public/cgu.html").read_text(encoding="utf-8")
    day, month, year = re.search(r"Dernière mise à jour : (\d{1,2}) (\w+) (\d{4})", html).groups()
    return f"{year}-{MONTHS[month]:02d}-{int(day):02d}"


def _recorded_cgu_version() -> str:
    # La migration la plus récente qui redéfinit la fonction fait foi.
    versions = []
    for path in sorted((ROOT / "backend").glob("supabase_migration_*.sql")):
        sql = path.read_text(encoding="utf-8")
        if "function public.record_cgu_acceptance" in sql:
            versions += re.findall(r"values \(new\.id, '(\d{4}-\d{2}-\d{2})'", sql)
    assert versions, "aucune migration ne définit record_cgu_acceptance"
    return max(versions)


def test_recorded_version_matches_published_cgu() -> None:
    assert _recorded_cgu_version() == _published_cgu_version()
