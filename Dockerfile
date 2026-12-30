FROM oven/bun:1

WORKDIR /app

# System deps: ffmpeg (audio/video processing) + yt-dlp (downloader, needs python3)
# yt-dlp has a folder that belongs to the user bun, so that it can update itself.
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    curl \
    ca-certificates \
    && mkdir /opt/yt-dlp \
    && curl -fL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
       -o /opt/yt-dlp/yt-dlp \
    && chmod +x /opt/yt-dlp/yt-dlp \
    && chown -R bun:bun /opt/yt-dlp \
    && apt-get purge -y curl \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/yt-dlp:${PATH}"

# yt-dlp runs YouTube's JavaScript with this. It doesn't support every version of Bun.
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

# Install JS deps first for better layer caching
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy the rest of the app (includes prisma/schema.prisma + migrations)
COPY . .

ENV DATABASE_URL="file:./prisma/data/dev.db"

RUN bunx prisma migrate deploy
RUN bunx prisma generate

# Starts as root, and goes on as the user bun.
CMD ["sh", "docker-entrypoint.sh"]
