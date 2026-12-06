#!/bin/bash
# ReplyR auf dem Strato-Server einrichten (Testbetrieb, replyr.pickadoc.de/app/, Homepage unter /). Idempotent.
# Eigener Benutzer, eigener Ordner, eigener Dienst. PlanR und andere Dienste werden nicht angefasst.
set -euo pipefail
[ "$(hostname -I | awk '{print $1}')" = "212.132.104.205" ] || { echo "falscher Server"; exit 1; }

id replyr >/dev/null 2>&1 || useradd --system --home /srv/replyr --shell /usr/sbin/nologin replyr
install -d -o replyr -g replyr -m 755 /srv/replyr
install -d -o replyr -g replyr -m 700 /srv/replyr/daten

# Programm (app, wissen, beispiele); node_modules vom vorigen Stand weiterverwenden
rm -rf /srv/replyr/prog.neu && mkdir /srv/replyr/prog.neu
tar -xzf /tmp/replyr.tgz -C /srv/replyr/prog.neu
if [ -d /srv/replyr/prog/app/node_modules ]; then mv /srv/replyr/prog/app/node_modules /srv/replyr/prog.neu/app/; fi
rm -rf /srv/replyr/prog.alt; [ -d /srv/replyr/prog ] && mv /srv/replyr/prog /srv/replyr/prog.alt
mv /srv/replyr/prog.neu /srv/replyr/prog
chown -R replyr:replyr /srv/replyr/prog
chmod -R go-w /srv/replyr/prog
cd /srv/replyr/prog/app
sudo -u replyr -H env HOME=/srv/replyr npm ci --no-audit --no-fund --loglevel=error

# Homepage (statisch, Caddy liest) – nur wenn mitgeliefert
if [ -f /tmp/replyr-homepage.tgz ]; then
  rm -rf /srv/replyr/homepage.neu && mkdir /srv/replyr/homepage.neu
  tar -xzf /tmp/replyr-homepage.tgz -C /srv/replyr/homepage.neu
  chown -R root:root /srv/replyr/homepage.neu
  chmod -R u=rwX,go=rX /srv/replyr/homepage.neu
  rm -rf /srv/replyr/homepage.alt; [ -d /srv/replyr/homepage ] && mv /srv/replyr/homepage /srv/replyr/homepage.alt
  mv /srv/replyr/homepage.neu /srv/replyr/homepage
  rm -f /tmp/replyr-homepage.tgz
fi

# Einstellungen: Passwort-Hash und Sitzungsschlüssel kommen nur als Datei (600, root)
install -d -o root -g root -m 700 /etc/replyr
if [ -f /tmp/replyr.env ]; then install -o root -g root -m 600 /tmp/replyr.env /etc/replyr/replyr.env; shred -u /tmp/replyr.env; fi
[ -f /etc/replyr/replyr.env ] || { echo "/etc/replyr/replyr.env fehlt"; exit 1; }

cat > /etc/systemd/system/replyr.service <<'UNIT'
[Unit]
Description=ReplyR Testbetrieb (replyr.pickadoc.de/app/)
After=network-online.target
Wants=network-online.target

[Service]
User=replyr
Group=replyr
WorkingDirectory=/srv/replyr/prog/app
EnvironmentFile=/etc/replyr/replyr.env
Environment=REPLYR_SERVER=1
Environment=REPLYR_HOST=127.0.0.1
Environment=REPLYR_PORT=8231
Environment=REPLYR_DATEN=/srv/replyr/daten
Environment=REPLYR_MOCK=suche
Environment=REPLYR_EMBED=0
Environment=REPLYR_BASIS=/app/
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/tsx/dist/cli.mjs src/api/server.ts
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/srv/replyr/daten
MemoryMax=1500M

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable replyr >/dev/null 2>&1

rollback() {
  echo "FEHLER – stelle vorigen Stand wieder her" >&2
  if [ -d /srv/replyr/prog.alt ]; then
    rm -rf /srv/replyr/prog.kaputt
    mv /srv/replyr/prog /srv/replyr/prog.kaputt || true
    mv /srv/replyr/prog.alt /srv/replyr/prog
    [ -d /srv/replyr/prog/app/node_modules ] || mv /srv/replyr/prog.kaputt/app/node_modules /srv/replyr/prog/app/ || true
    systemctl restart replyr || true
  else
    systemctl stop replyr || true
  fi
  journalctl -u replyr --since "-2 min" --no-pager | tail -15
  rm -f /tmp/replyr.tgz
  exit 1
}

systemctl restart replyr
sleep 8
systemctl is-active --quiet replyr || rollback
code_root=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8231/ || echo 000)
code_api=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8231/api/status || echo 000)
echo "active"
echo "lokal / $code_root, /api/status ohne Anmeldung $code_api"
[ "$code_root" = "200" ] || rollback
# 401 mit Anmeldung, 200 mit Dev-Schalter REPLYR_DEV_OFFEN=1
[ "$code_api" = "401" ] || [ "$code_api" = "200" ] || rollback
rm -f /tmp/replyr.tgz
echo "fertig"
