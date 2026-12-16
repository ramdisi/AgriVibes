cat <<'EOF' > ~/AgriVibes/mcp/Dockerfile
FROM python:3.12-slim

WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY . .
RUN uv sync --frozen --no-dev

EXPOSE 8001
CMD ["uv", "run", "--no-dev", "fieldsat", "--transport", "http", "--host", "0.0.0.0", "--port", "8001"]
EOF
