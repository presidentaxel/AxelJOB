#!/usr/bin/env bash
# AXE-1148 : signale à IndexNow (Bing & co) les URL du sitemap servi par la prod.
# À lancer seulement après un déploiement prod réussi. Ne fait jamais échouer
# le déploiement : toute erreur est loggée et le script sort en 0.
set -u

SITE="https://job.axelproject.fr"
HOST="job.axelproject.fr"
# Clé publique par conception, servie par frontend/public/<clé>.txt
KEY="5d879379b65327318045351090866ab2"

if ! sitemap="$(curl -fsS --max-time 15 "$SITE/sitemap.xml")"; then
  echo "indexnow: sitemap illisible, ping ignoré" >&2
  exit 0
fi
urls="$(printf '%s' "$sitemap" | grep -o '<loc>[^<]*' | sed 's/<loc>//' | tr -d '\r' | sed 's/.*/"&"/' | paste -sd, -)"
if [ -z "$urls" ]; then
  echo "indexnow: aucune URL dans le sitemap, ping ignoré" >&2
  exit 0
fi

body="{\"host\":\"$HOST\",\"key\":\"$KEY\",\"keyLocation\":\"$SITE/$KEY.txt\",\"urlList\":[$urls]}"
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 \
  -H 'Content-Type: application/json; charset=utf-8' \
  -d "$body" https://api.indexnow.org/indexnow)" || code="erreur réseau"
case "$code" in
  200|202) echo "indexnow: ping OK ($code)" ;;
  *) echo "indexnow: ping KO ($code), déploiement non bloqué" >&2 ;;
esac
exit 0
