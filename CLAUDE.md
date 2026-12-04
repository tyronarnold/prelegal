# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The catalog lists 12 templates (the Mutual NDA and its Cover Page are separate entries). See "Implementation status" below for what is built so far.

## Development process

When instructed to build a feature:

1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools

## AI design

When writing code to make calls to LLMs, use your Cerebras skill to use LiteLLM via OpenRouter to the `anthropic/claude-haiku-5.5` model (LiteLLM model string `openrouter/anthropic/claude-haiku-5.5`) with Cerebras as the inference provider. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENROUTER_API_KEY in the .env file in the project root. docker compose passes .env into the container at runtime; it is never copied into the image.

## Technical design

The entire project should be packaged into a Docker container.  
The backend should be in backend/ and be a uv project, using FastAPI.  
The frontend should be in frontend/  
The database should use SQLLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in.  
The frontend is statically exported (`output: "export"`, `trailingSlash: true`) to frontend/out and served by FastAPI.  
There should be scripts in scripts/ for:

```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```

Backend available at http://localhost:8000

## Color Scheme

- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Implementation status

Done (PL-2 to PL-6):

- **Templates**: Common Paper templates in templates/, listed in catalog.json. `documents.json` (project root) lists the 11 documents Prelegal drafts (every catalog entry except the NDA Cover Page): for each, its template, two party roles and Key Terms (id, label, description, optional). The frontend build and the backend both read it with catalog.json; Docker copies both into each stage.
- **Legal Document Creator**: AI chat on the left; until a document is chosen the right pane lists the documents, then it shows the live preview and PDF download (frontend/components/document, frontend/lib/document). The Mutual NDA keeps its own Cover Page template and typed fields (frontend/lib/nda); every other document gets a generated Key Terms cover page (`lib/document/keyTerms.ts`) followed by its Standard Terms, parsed into nested clauses that keep the template's numbers (`lib/document/parseTerms.ts`). Everything is read at build time by the server component in `app/(app)/page.tsx`.
- **AI chat**: `POST /api/chat` (backend/app/routers/chat.py) is stateless: the browser sends the conversation, the state (`documentId`, the NDA's fields, and the other document's `terms`: Key Term values by id plus two parties) and today's date. One Structured Outputs reply (`ChatReply` in `documents/conversation.py`) can choose or switch the document and record fields; document and Key Term ids are fixed enums. `conversation.py` applies it: on a switch the parties, effective date, governing law and courts carry over; `nda.py` and `terms.py` validate and merge. `documents/prompt.py` builds the instructions (catalog, unsupported-document handling, the chosen document's fields); `registry.py` loads documents.json. `app/llm.py` is the only code that calls LiteLLM; tests replace it via the `get_completer` dependency. The frontend uses a generic `components/chat/ChatPanel` and `lib/chat/api.ts` (`sendChat`). The chat lives in memory, so a refresh starts over.
- **Backend**: FastAPI in backend/app (`create_app()` factory in main.py, settings in config.py, SQLite in db.py, routers in routers/). On startup it recreates the database with a `users` table (id, email unique case-insensitive, password_hash, created_at). Endpoints: `GET /api/health` and `POST /api/chat`. Unknown `/api/*` paths return JSON 404; the static frontend is mounted last at `/`.
- **Fake login**: `/login/` accepts any non-empty email and password; only the email is kept in localStorage. `SessionGate` guards the `(app)` and `(auth)` route groups. All session access goes through `lib/auth/session.ts` and `useSession`, so real auth replaces only those.
- **Docker**: multi-stage Dockerfile (node:24-slim builds the frontend, python:3.12-slim + uv runs the backend) and docker-compose.yml (port 8000, optional .env, healthcheck, no volume). The six scripts in scripts/ run `docker compose up --build --detach --wait` / `docker compose down`.
- **Tests**: backend pytest (`cd backend && uv run pytest`; tests that call the real LLM run only with `uv run pytest -m live`), frontend vitest (`cd frontend && npm test`). The brand colours are Tailwind tokens (`brand-yellow`, `brand-blue`, `brand-purple`, `brand-navy`, `brand-gray`) in globals.css.

Not built yet: real sign up and sign in (no auth endpoints, so `/api/chat` is open) and document persistence.

Notes:

- Next.js `cacheComponents` and `partialPrefetching` break the static export, so leave them off.
- The static export cannot proxy `/api` under `next dev` (port 3000), so test anything that calls the backend, such as the chat, through the backend on port 8000 (the scripts or `uv run uvicorn app.main:app`).
- Merge PRs with the `gh` CLI: the GitHub MCP token cannot merge (it returns 403).
- Branches are `feature/PL-<n>-<slug>`; commit subjects end with the Jira key, e.g. "... (PL-4)".
- To add or change a document, edit documents.json; no code changes are needed. `test_registry.py` checks each Key Term label against its template, and `parseTerms.test.ts` parses every template and checks its internal "Section X.Y" references.
- Chat replies are plain text: the assistant confirms what it recorded, then a blank line, then its next question (the user asked for this; `test_prompt.py` and the live tests check it). Reply style rules live in `documents/prompt.py`.
- Every document's parsed template is built into the home page (365 KB, 68 KB gzipped). If it grows much more, load the chosen document's template on demand instead.
