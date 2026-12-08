#!/bin/sh
# PlanR-PDF (08.12.2026): Chrome braucht ein beschreibbares Zuhause. Der Dienst planr darf nur /tmp (privat) schreiben.
# Liegt auf dem Server als /usr/local/bin/planr-chrome (install -m 755). Dazu dort:
#   Google Chrome (google-chrome-stable, .deb von dl.google.com)
#   Schrift Selawik in /usr/local/share/fonts/selawik, /etc/fonts/conf.d/60-segoe-selawik.conf: "Segoe UI" -> Selawik
export HOME=/tmp/planr-chrome-home
export XDG_CONFIG_HOME=$HOME/.config XDG_CACHE_HOME=$HOME/.cache XDG_DATA_HOME=$HOME/.local/share
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_DATA_HOME"
exec /usr/bin/google-chrome-stable --disable-crash-reporter --no-crashpad "$@"
