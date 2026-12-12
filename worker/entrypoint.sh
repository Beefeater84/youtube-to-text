#!/bin/sh
# YouTube changes often and old yt-dlp versions stop working.
# Try to update it on every start; never block startup if offline.
if [ "${YTDLP_AUTO_UPDATE:-1}" = "1" ]; then
  echo "[worker] checking for yt-dlp updates..."
  timeout 120 pip install --no-cache-dir --quiet --upgrade "yt-dlp[default]" \
    || echo "[worker] yt-dlp update skipped"
fi

exec "$@"
