"""AXE-1514 : l'app (/app/…) sort de l'index des moteurs de recherche."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_app_location_sends_noindex_header():
    conf = (ROOT / "frontend" / "nginx.conf").read_text(encoding="utf-8")
    block = re.search(r"location ~ \^/app\(/\|\$\) \{(.*?)\}", conf, re.S)
    assert block, "bloc location /app introuvable"
    assert 'add_header X-Robots-Tag "noindex, nofollow" always;' in block.group(1)
    # L'en-tête ne doit concerner que l'app, pas l'accueil ni les guides.
    assert conf.count("X-Robots-Tag") == 1


def test_robots_lets_crawlers_read_the_noindex():
    text = (ROOT / "frontend" / "public" / "robots.txt").read_text(encoding="utf-8")
    rules = [line.strip() for line in text.splitlines() if not line.startswith("#")]
    assert not any(r.startswith("Disallow: /app") for r in rules)
    assert "Disallow: /api/" in rules
