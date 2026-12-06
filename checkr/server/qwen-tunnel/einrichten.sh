#!/bin/bash
# Läuft auf dem PC (Git Bash). Richtet den Qwen-Rücktunnel für ReplyR ein. Idempotent.
# 1) eigener Schlüssel auf pickadoc1  2) Server erlaubt diesem Schlüssel nur 127.0.0.1:40215, keine Shell
# 3) Tunnel-Container auf pickadoc1 starten  4) Prüfung vom Server aus
set -euo pipefail
HIER="$(cd "$(dirname "$0")" && pwd)"
ssh -o BatchMode=yes pickadoc1 'test -f ~/.ssh/id_ed25519_replyr_qwen || ssh-keygen -q -t ed25519 -N "" -C replyr-qwen-tunnel -f ~/.ssh/id_ed25519_replyr_qwen'
PUB=$(ssh -o BatchMode=yes pickadoc1 'cat ~/.ssh/id_ed25519_replyr_qwen.pub')
ZEILE="permitlisten=\"127.0.0.1:40215\",no-pty,no-agent-forwarding,no-X11-forwarding,no-user-rc,command=\"echo tunnel-only\" $PUB"
printf '%s\n' "$ZEILE" | ssh -o BatchMode=yes asterisk-live 'read -r Z; K=$(echo "$Z" | awk "{print \$NF}"); grep -qF "replyr-qwen-tunnel" /root/.ssh/authorized_keys || { cp /root/.ssh/authorized_keys /root/.ssh/authorized_keys.vor-replyr-qwen; printf "%s\n" "$Z" >> /root/.ssh/authorized_keys; echo "Schlüssel eingetragen"; }'
ssh -o BatchMode=yes pickadoc1 'mkdir -p ~/replyr-qwen-tunnel'
scp -q "$HIER/compose.yml" pickadoc1:replyr-qwen-tunnel/compose.yml
ssh -o BatchMode=yes pickadoc1 'cd ~/replyr-qwen-tunnel && docker compose up -d'
sleep 15
ssh -o BatchMode=yes asterisk-live 'curl -s -m 8 http://127.0.0.1:40215/v1/models | head -c 120; echo'
