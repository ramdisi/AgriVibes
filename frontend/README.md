# AgriVibe React Frontend (`agrivibe-fe-react`)

A **React JS (Vite)** frontend for **AgriVibe**, a multi-agent farm advisor for paddy farmers in Sri Lanka. It recreates all features of the original Gradio frontend (`agrivibe-fe-main`) as a client-side React single-page application that communicates with the FastAPI backend (`agrivibe-be`) strictly over HTTP.

```text
Browser (React SPA, :3000) ──HTTP (CORS)──▶ agrivibe-be (FastAPI, :8000) ──┬─▶ Postgres (threads, memory, turns)
                                                                           ├─▶ Pinecone (knowledge passages)
                                                                           └─▶ fieldsat-mcp-server (:8001)
```

---

## Features (Parity with Gradio UI)

- **Conversation Sidebar & Responsive Mobile Drawer**: Lists saved conversations from Postgres (`GET /threads`), supports starting a **New chat**, reopening past conversations (`GET /threads/{thread_id}`), and **Delete conversation** with browser confirmation (`DELETE /threads/{thread_id}`). Uses a modal `<dialog>` drawer on mobile viewports (`<= 768px`).
- **URL State Synchronization (`?thread=<id>`)**: Keeps the active conversation ID in the URL query string using `history.replaceState` / `history.pushState` and handles `popstate` so page reloads, shared links, and browser Back/Forward navigation reopen the right thread.
- **Collapsible Multi-Agent Traces & Source Citations**:
  - Each turn displays **Worked with N agents** (`<details>`) with end-to-end duration, warning status if any specialist failed (`No data from ...`), and nested steps for `list_fields`, `save_requirements`, `Weather agent`, `Farm context agent`, `Knowledge agent`, and `Advisory agent` with formatted metrics (`rainfall_last_7_days_mm` → `Rainfall last 7 days 112 mm`, `ndvi_change_percentage` → `NDVI change -15.2%`).
  - Inline passage IDs like `[cg-06-fertiliser-3]` are converted to numbered references (`[1]`, `[2]`, or `[CG-06]`) matching the collapsible **Used N sources** section, which displays document filename, page number, rerank score, and truncated passage quote.
- **Pending & Error States**: Immediately shows the farmer's question and a spinning **Asking the agents** indicator while `POST /chat` runs (up to 180s timeout). Maps network, timeout, `404`, `422`, `500`, and invalid JSON responses into readable messages without losing existing conversation history (except `404`, which resets a deleted conversation).
- **Empty State & Starter Suggestions**: Greets the farmer by first name and provides 6 clickable starter prompts (including FieldSat failure/slow demo scenarios).
- **Backend Health & Identity**: Checks `GET /health` on startup (displaying an offline alert banner with a **Retry** button while preserving `?thread=<id>`) and fetches the active farmer from `GET /me` (falling back to `VITE_FARMER_ID` / `VITE_FARMER_NAME`).
- **Light & Dark Theme**: Follows the system preference (`prefers-color-scheme`) with `color-scheme: light dark` using the shadcn/ui neutral palette and Geist / Geist Mono typography.

---

## How to Configure with the Backend

Unlike Gradio (which ran Python server-side and made server-to-server HTTP requests), a React SPA makes HTTP requests **directly from the user's browser** to the FastAPI backend. Because of this, **CORS** and **URL configuration** must match on both sides.

### 1. Start FieldSat MCP Server & AgriVibe Backend

In two separate terminals:

```bash
# Terminal 1: FieldSat MCP server on port 8001
uv run fieldsat --demo --transport http --port 8001

# Terminal 2: AgriVibe FastAPI backend on port 8000 (inside agrivibe-be)
uv run fastapi dev
```

Make sure the backend's `.env` has valid `OPENAI_API_KEY`, `PINECONE_API_KEY`, `DATABASE_URL`, and `CORS_ORIGINS`:

- `vite.config.js` configures the React dev server to run on **`http://localhost:3000`**, which already matches `agrivibe-be`'s default `cors_origins: list[str] = ["http://localhost:3000"]` in `src/agrivibe/config.py`.
- **If you open the app via `http://127.0.0.1:3000` or another port (e.g., `5173`)**, update `CORS_ORIGINS` in `agrivibe-be`'s `.env` as a JSON array:
  ```env
  CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]
  ```

### 2. Configure Frontend Environment Variables

Copy `.env.example` to `.env` in `agrivibe-fe-react`:

```powershell
# Windows PowerShell
copy .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Available variables in `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `VITE_AGRIVIBE_API` | `http://127.0.0.1:8000` | Base URL of the FastAPI backend (`agrivibe-be`). |
| `VITE_AGRIVIBE_TIMEOUT_MS` | `180000` | Request timeout in milliseconds (180s). Multi-agent decision turns can take up to 2 minutes. |
| `VITE_FARMER_ID` | `frm_7f3a9c2e` | Fallback farmer ID shown in the sidebar if `GET /me` has not loaded or backend is offline. Keep aligned with `agrivibe-be`'s `.env`. Never sent in requests. |
| `VITE_FARMER_NAME` | `Nimal Perera` | Fallback farmer display name shown in the greeting and sidebar before `GET /me` resolves. |

> **Identity note**: Just like the Gradio frontend, this React app **never** sends `user_id` or `farmer_id` in `POST /chat` or thread endpoints. The backend resolves `current_farmer()` server-side and exposes it via `GET /me`.

### 3. Install Dependencies & Run

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** in your browser.

### 4. Test & Production Build

```bash
# Run unit and component tests (Vitest + React Testing Library)
npm test

# Build optimized static bundle into dist/
npm run build

# Preview the production build locally on port 3000
npm run preview
```

---

## Backend API Endpoints Used

| Method | Path | Request Body | Response / Purpose |
|---|---|---|---|
| `GET` | `/health` | — | Checks `{"status": "ok"}` on initial load and retry |
| `GET` | `/me` | — | Fetches `{ id, name }` for the active farmer |
| `GET` | `/threads` | — | Lists `ThreadSummary[]` in the sidebar |
| `GET` | `/threads/{thread_id}` | — | Loads full `Thread` (`history` of turns & evidence) |
| `POST` | `/chat` | `{"message", "thread_id"}` | Sends a question and returns `ChatResponse` (`404` if missing, `422` if invalid) |
| `DELETE` | `/threads/{thread_id}` | — | Deletes a conversation (`204 No Content`) |

---

## Functionality of Created Files

### Root Configuration & Entry Files

- [`package.json`](package.json): Defines project metadata, runtime dependencies (`react`, `react-dom`, `react-markdown`, `lucide-react`), test/build devDependencies (`vite`, `@vitejs/plugin-react`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`), and npm scripts (`dev`, `build`, `preview`, `test`).
- [`vite.config.js`](vite.config.js): Configures Vite with `@vitejs/plugin-react`, sets dev/preview server port to `3000` (matching backend CORS defaults), and configures Vitest with `jsdom` and `src/test/setup.js`.
- [`index.html`](index.html): HTML shell with `<meta name="color-scheme" content="light dark">` to prevent theme flash, Geist & Geist Mono Google Fonts, AgriVibe favicon, and `#root` mount element.
- [`.env.example`](.env.example): Template for `VITE_AGRIVIBE_API`, `VITE_AGRIVIBE_TIMEOUT_MS`, `VITE_FARMER_ID`, and `VITE_FARMER_NAME`.
- [`.gitignore`](.gitignore): Ignores `node_modules`, `dist`, `.env*`, and editor/log files.
- [`public/agrivibe.svg`](public/agrivibe.svg): AgriVibe seedling SVG icon used as both the page favicon and assistant avatar.

### Application Configuration & API Layer (`src/`)

- [`src/settings.js`](src/settings.js): Reads `VITE_*` environment variables (`API`, `TIMEOUT_MS`, `FARMER_ID`, `FARMER_NAME`) and exports the 6 `SUGGESTIONS` starter prompts.
- [`src/api/models.js`](src/api/models.js): Implements runtime schema validators (`parseSource`, `parseFinding`, `parseTurn`, `parseChatReply`, `parseThreadSummary`, `parseThread`, `parseFarmer`, `SchemaValidationError`) mirroring `src/agrivibe/models/` in `agrivibe-be`, plus domain helpers (`isFindingOk`, `isFindingCovered`, `getTurnFieldId`, `getTurnSources`). Extra fields added by the backend are safely ignored.
- [`src/api/client.js`](src/api/client.js): Provides `AgriVibeClient` (and singleton `agrivibe`) wrapping `fetch` with `AbortController` timeouts and mapping failures into `BackendUnavailable` and `ConversationNotFound` with farmer-readable messages (`404`, `422`, `5xx`, timeout, network error, invalid JSON/schema). Supports injecting a custom `fetchImpl` for tests.

### Data Presenters / Contracts (`src/contracts/`)

- [`src/contracts/evidence.js`](src/contracts/evidence.js): Converts raw backend tool names (`STEPS`), specialist findings (`FINDING_OF`, `FINDING_TITLES`), citation IDs (`cite`, `guide`), data keys/units (`metric`), and status badges (`status`: `Done`, `No data`, `Not in the guides`) into readable text and Markdown (`evidence`).
- [`src/contracts/messages.js`](src/contracts/messages.js): Transforms a backend `Turn` into UI-ready structures (`buildTrace`, `buildSourceList`, `buildTurnView`), including agent step counts, missing-data warnings, duration rounding, and 220-character word-boundary quote truncation.
- [`src/contracts/page.js`](src/contracts/page.js): Computes page-level display data (`getHeaderInfo` for title, latest `field_id`, and online/offline status; `getGreeting` for the empty-state welcome; `getOfflineAlert` for the unreachable-backend warning).

### State Hook, Components & Styling (`src/hooks/`, `src/components/`, `src/styles/`)

- [`src/hooks/useAgriVibe.js`](src/hooks/useAgriVibe.js): Central React hook managing conversation state (`threadId`, `turns`, `threads`, `online`, `farmer`, `pendingQuestion`, `failedTurn`, `loadingThread`, `toast`), initial `/health` + `/me` + `/threads` loading, `?thread=<id>` URL synchronization (`replaceState`, `pushState`, `popstate`), thread creation/switching/deletion, chat submission, and structured JSON `console.info` turn logging.
- [`src/components/Sidebar.jsx`](src/components/Sidebar.jsx): Renders `SidebarContent` with the `AgriVibe` title, **New chat** button, scrollable `Conversations` list with active selection, **Delete conversation** button, and bottom-pinned farmer badge (`name` + `id`).
- [`src/components/ChatHeader.jsx`](src/components/ChatHeader.jsx): Renders the conversation header showing the active title, mobile drawer menu button, latest memory `Field <id>` code badge, and `Backend online` / `Backend offline` dot indicator.
- [`src/components/EmptyState.jsx`](src/components/EmptyState.jsx): Displays the personalized greeting and the 6 clickable suggestion cards when starting a new conversation.
- [`src/components/TurnItem.jsx`](src/components/TurnItem.jsx): Renders `TurnItem` (user bubble with copy button, collapsible `AgentTrace` `<details>` with nested tool steps, `ReactMarkdown`-rendered assistant answer with copy button, and collapsible `SourceList` `<details>`), `PendingTurn` (spinning in-progress indicator), and `FailedTurn` (inline error alert).
- [`src/components/Composer.jsx`](src/components/Composer.jsx): Auto-resizing `<textarea>` composer with `Enter` to send, `Shift+Enter` for newline, 2000-character limit indicator, and circular send button.
- [`src/App.jsx`](src/App.jsx): Composes the desktop sidebar, mobile `<dialog>` drawer, `ChatHeader`, offline alert banner with retry action, auto-scrolling chat viewport, `Composer`, and dismissible toast notifications.
- [`src/main.jsx`](src/main.jsx): React entry point mounting `<App />` and importing `src/styles/theme.css`.
- [`src/styles/theme.css`](src/styles/theme.css): Implements the shadcn/ui neutral light/dark palette (`color-scheme: light dark` and `prefers-color-scheme: dark`), responsive grid/drawer layout, collapsible `<details>` styling, Markdown typography, composer focus ring, and spinner animation.

### Tests (`src/test/`)

- [`src/test/setup.js`](src/test/setup.js): Registers `@testing-library/jest-dom/vitest` matchers.
- [`src/test/evidence.test.js`](src/test/evidence.test.js): Tests citation replacement, metric unit formatting, specialist status labels, and evidence summary rendering.
- [`src/test/messages.test.js`](src/test/messages.test.js): Tests turn view generation, nested trace steps, missing-data flagging, empty tool lists, and source list formatting.
- [`src/test/client.test.js`](src/test/client.test.js): Tests `AgriVibeClient` request payloads (verifying `farmer_id`/`user_id` is never sent), thread CRUD calls, `404` -> `ConversationNotFound`, error mapping, and `/health` checks.
- [`src/test/app.test.jsx`](src/test/app.test.jsx): End-to-end UI component tests covering startup health/greeting, offline URL preservation, suggestion submission, error retention, and confirmed conversation deletion.

---

## Demo Questions to Try

| Ask | Expected Behaviour |
|---|---|
| `Is my Minneriya paddy field stressed?` | Runs Farm context and Weather agents; displays metrics and summary |
| `Should I spray fungicide on my Minneriya field this week?` | Runs all specialists plus Advisory agent with cited `[1]` sources |
| `What is the urea rate for Bg 352?` | Runs Knowledge agent and lists cited cultivation guide passages |
| `Is field SL-PADDY-SAT-FAIL stressed?` | Flags `No data from Farm context` in the trace while answering from available data |
| `Has it rained much on field SL-PADDY-WEATHER-FAIL?` | Flags `No data from Weather` in the trace |
| `Should I apply urea on field SL-PADDY-SLOW this week?` | Shows pending spinner until the slower specialist completes |
