# Docker Official Images via AWS's public mirror: Docker Hub rate-limits shared CI machines.
FROM public.ecr.aws/docker/library/python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never

WORKDIR /app

# Dependencies first, so code changes don't reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY README.md ./
COPY src ./src
RUN uv sync --frozen --no-dev

RUN useradd --create-home --uid 1000 glassbox \
    && mkdir /app/data && chown glassbox /app/data
USER glassbox

# Without GLASSBOX_DATABASE_URL the API keeps a SQLite file here; production points it at Postgres.
# Migrations run on startup.
ENV PATH="/app/.venv/bin:$PATH" \
    PORT=8000 \
    GLASSBOX_DATABASE_URL=sqlite+aiosqlite:////app/data/glassbox.db
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/v1/health')"

CMD ["sh", "-c", "exec uvicorn glassbox_api.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers"]
