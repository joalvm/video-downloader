#!/bin/sh
set -e

# Sites (especially YouTube) change often and old yt-dlp versions stop working.
# When enabled, upgrade yt-dlp on every container start; failures are not fatal.
if [ "${YTDLP_AUTO_UPDATE:-false}" = "true" ]; then
    echo "Updating yt-dlp..."
    if pip install --quiet --upgrade "yt-dlp[default,curl-cffi]"; then
        echo "yt-dlp $(yt-dlp --version)"
    else
        echo "yt-dlp update failed, using installed version $(yt-dlp --version)"
    fi
fi

exec "$@"
