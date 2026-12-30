#!/bin/sh
set -e

# Starts as root for one thing: to give the mounted folders to the user that sprentor runs as. Older versions ran as
# root, so what they left there belongs to root.
if [ "$(id -u)" = 0 ]; then
  for dir in /app/prisma/data /app/downloads /app/data; do
    mkdir -p "$dir"
    find "$dir" ! -user bun -exec chown -h bun:bun {} + || echo "Could not give all of $dir to the user bun"
  done
  exec setpriv --reuid=bun --regid=bun --init-groups --no-new-privs env HOME=/home/bun sh "$0"
fi

# Video sites change often, so get the newest yt-dlp at every start. Without internet, the one in the image is used.
timeout 60 yt-dlp -U || echo "Could not update yt-dlp"
bunx prisma migrate deploy
exec bun run index.ts
