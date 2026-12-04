# ---- Stage 1: build the frontend into static files ----
FROM node:24-slim AS frontend-build

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
# The build reads the agreement templates from ../templates, so keep them beside frontend/.
COPY templates/ /app/templates/
RUN npm run build


# ---- Stage 2: the FastAPI backend, serving the API and the static frontend ----
FROM python:3.12-slim AS runtime

COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv

ENV PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PRELEGAL_DB_PATH=/app/data/prelegal.db \
    PRELEGAL_STATIC_DIR=/app/frontend/out

WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev

COPY backend/app ./app
COPY --from=frontend-build /app/frontend/out /app/frontend/out

EXPOSE 8000
CMD ["uv", "run", "--no-sync", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
