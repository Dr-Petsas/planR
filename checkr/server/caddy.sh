#!/bin/bash
# Hängt den ReplyR-Block an die Caddyfile an (nur wenn noch nicht drin), prüft vorher, lädt Caddy neu.
set -eu
F=/etc/caddy/Caddyfile
if grep -q '^replyr.pickadoc.de ' "$F"; then
  echo "schon drin"
else
  cp "$F" "$F.vor-replyr-$(date +%Y%m%d-%H%M)"
  tr -d '\r' < /tmp/caddy-replyr.txt > /tmp/caddy-replyr.lf
  cat "$F" /tmp/caddy-replyr.lf > /tmp/Caddyfile.neu
  if caddy validate --config /tmp/Caddyfile.neu --adapter caddyfile >/tmp/caddy-validate.log 2>&1; then
    install -m 644 /tmp/Caddyfile.neu "$F"
    echo "eingetragen"
  else
    tail -3 /tmp/caddy-validate.log
    exit 1
  fi
fi
systemctl reload caddy
sleep 3
systemctl is-active caddy
curl -s -o /dev/null -w "planr %{http_code}\n" https://planr.pickadoc.de/
curl -s -o /dev/null -w "replyr-app (lokal) %{http_code}\n" http://127.0.0.1:8231/
curl -s -o /dev/null -w "liveavatar %{http_code}\n" https://liveavatar.pickadoc.ai/
