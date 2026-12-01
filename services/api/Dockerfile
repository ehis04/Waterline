# Build from the repository root: docker build -f services/api/Dockerfile .
FROM python:3.12-slim

RUN pip install --no-cache-dir uv==0.11.32

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

COPY . .
RUN uv sync --frozen --no-dev \
    && useradd --create-home --uid 10001 waterline \
    && chown -R waterline /app

USER waterline
EXPOSE 8000
CMD ["sh", "services/api/start.sh"]
