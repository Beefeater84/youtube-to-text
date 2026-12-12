# Build context: repository root (see docker-compose.yml)
FROM python:3.12-slim

# yt-dlp needs a JavaScript runtime to solve YouTube's player challenges.
COPY --from=denoland/deno:bin /deno /usr/local/bin/deno

ENV PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_ROOT_USER_ACTION=ignore \
    TRANSCRIPTS_DIR=/data/transcripts \
    SCHEMA_FILE=/app/db/schema.sql

WORKDIR /app

COPY worker/pyproject.toml .
COPY worker/src ./src
RUN pip install --no-cache-dir .

COPY db/schema.sql ./db/schema.sql
COPY worker/entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
CMD ["python", "-m", "src.main"]
