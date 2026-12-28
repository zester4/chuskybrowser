#!/bin/sh
# Container entrypoint. It starts as root only long enough to make the data
# volume owned by the app user, then drops to that user and runs the command.
# The server itself never runs as root.
set -eu

APP_UID="${CHUSKY_APP_UID:-1000}"
APP_GID="${CHUSKY_APP_GID:-0}"
DATA_DIR="${CHUSKY_DATA_DIR:-/data}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # A fresh volume is root-owned. Only walk the whole tree when the top
  # directory is not already the app user's, so restarts stay fast.
  if [ "$(stat -c %u "$DATA_DIR")" != "$APP_UID" ]; then
    chown -R "$APP_UID:$APP_GID" "$DATA_DIR"
  fi
  exec setpriv --reuid="$APP_UID" --regid="$APP_GID" --clear-groups -- "$@"
fi

exec "$@"
