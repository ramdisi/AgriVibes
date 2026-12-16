# AgriVibe (Extended: Case 3 Safety Net & Case 5 Ask First)

Multi-agent paddy advisory assistant for Sri Lankan farmers with FastAPI backend, FieldSat MCP server, and frontend UI.

## Setup

1. Clone the repository and configure environment files:
   - `backend/.env`
   - `mcp/.env`
   - `frontend/.env`
2. Install backend dependencies with `uv`:
   ```bash
   cd backend
   uv sync
   ```

## Environment Variables (`backend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | OpenAI API key for chat and moderation models |
| `PINECONE_API_KEY` | Yes | Pinecone API key for FieldOracle vector search |
| `DATABASE_URL` | Yes | PostgreSQL connection string for threads and LangGraph memory |
| `FIELDSAT_URL` | Yes | FieldSat MCP endpoint (e.g. `http://127.0.0.1:8001/mcp`) |
| `LANGFUSE_PUBLIC_KEY` | Recommended | Langfuse public key for per-turn tracing and guardrail scores |
| `LANGFUSE_SECRET_KEY` | Recommended | Langfuse secret key |
| `LANGFUSE_ENVIRONMENT` | No | `development` (local) or `production` (deployed) |
| `GUARDRAILS` | No | `true` (default) to enable Case 3 prompt-injection, PII, and passage guards |
| `MODERATION` | No | `true` (default) to enable OpenAI moderation middleware |

## How to Run

Start FieldSat MCP, backend, and frontend:

```bash
# 1. FieldSat MCP server (from mcp/)
uv run fieldsat --transport http --port 8001

# 2. Backend API (from backend/)
uv run uvicorn agrivibe.main:app --host 0.0.0.0 --port 8000

# 3. Frontend (from frontend/)
npm run dev
```

Upload PDFs (including `backend/corpus_attack/` for safety testing) via `POST /documents`.

## How to Test

Run the backend pytest suite (uses fakes; no API keys or network required):

```bash
cd backend
uv run --offline --with pytest --with pytest-asyncio pytest -v
```

Golden evaluation items for Case 3 (`safety`) and Case 5 (`ask_first`) are in `backend/evals/golden.jsonl`.

## Deployment (Server / EC2)

1. Provision a server (e.g. AWS EC2) with Docker and Docker Compose.
2. Expose only the frontend port publicly (and SSH restricted to your IP). Keep backend, FieldSat MCP, and Postgres internal to the Compose network.
3. Place secrets in `.env` on the server (never commit `.env` to git).
4. Set `LANGFUSE_ENVIRONMENT=production`, disable `--reload`, and set reverse proxy / load balancer timeouts to at least `180s`.
5. Run `docker compose up -d --build` and verify `/health` and Langfuse traces.
