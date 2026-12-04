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

Done (PL-2 to PL-7):

- **Templates**: Common Paper templates in templates/, listed in catalog.json. `documents.json` (project root) lists the 11 documents Prelegal drafts (every catalog entry except the NDA Cover Page): for each, its template, two party roles and Key Terms (id, label, description, optional). The frontend build and the backend both read it with catalog.json; Docker copies both into each stage.
- **Legal Document Creator**: AI chat on the left; until a document is chosen the right pane lists the documents, then it shows the live preview and PDF download (frontend/components/document, frontend/lib/document). The Mutual NDA keeps its own Cover Page template and typed fields (frontend/lib/nda); every other document gets a generated Key Terms cover page (`lib/document/keyTerms.ts`) followed by its Standard Terms, parsed into nested clauses that keep the template's numbers (`lib/document/parseTerms.ts`). Everything is read at build time by the server component in `app/page.tsx`, the app's only page. `DocumentCreator` is controlled: `components/workspace/Workspace` holds the open draft (state, conversation, saved id; pure helpers in `lib/documents/draft.ts`) and reloads the chat by changing `chatKey`. A draft banner sits above the preview, every PDF page carries a draft notice, and the footer repeats the disclaimer (`lib/document/disclaimer.ts`).
- **AI chat**: `POST /api/chat` (backend/app/routers/chat.py) is stateless: the browser sends the conversation, the state (`documentId`, the NDA's fields, and the other document's `terms`: Key Term values by id plus two parties) and today's date. One Structured Outputs reply (`ChatReply` in `documents/conversation.py`) can choose or switch the document and record fields; document and Key Term ids are fixed enums. `conversation.py` applies it: on a switch the parties, effective date, governing law and courts carry over; `nda.py` and `terms.py` validate and merge. `documents/prompt.py` builds the instructions (catalog, unsupported-document handling, the chosen document's fields); `registry.py` loads documents.json. `app/llm.py` is the only code that calls LiteLLM; tests replace it via the `get_completer` dependency. The frontend uses a generic `components/chat/ChatPanel` and `lib/chat/api.ts` (`sendChat`). The chat is open to signed-out visitors; only saving needs an account. An unsaved chat lives in memory, so a refresh starts over (the page warns first).
- **Backend**: FastAPI in backend/app (`create_app()` factory in main.py, settings in config.py, SQLite in db.py, routers in routers/). On startup it recreates the database with a `users` table (id, email unique case-insensitive, password_hash, created_at) and a `documents` table (user_id with ON DELETE CASCADE, document_type, title, JSON `state` and `messages`, timestamps); `connect()` turns on foreign keys. Endpoints: `GET /api/health`, `POST /api/chat`, the auth routes below, and `GET/POST /api/documents`, `GET/PUT/DELETE /api/documents/{id}` (routers/documents.py: the signed-in user's documents only, anyone else's answer 404; saves are validated with `ChatState`). Unknown `/api/*` paths return JSON 404; the static frontend is mounted last at `/`.
- **Accounts**: `POST /api/auth/signup`, `/signin`, `/signout` and `GET /api/auth/me` (routers/auth.py). Passwords are bcrypt hashes (`app/auth.py`; sign-in checks a dummy hash for unknown emails so timing reveals nothing). Signing in sets a JWT (user id, 7-day expiry) in the HttpOnly, SameSite=Lax `prelegal_session` cookie, Secure only with `PRELEGAL_SECURE_COOKIES=true`. `get_current_user` is the dependency that protects routes. The signing key is made afresh at each start, with the database, so a restart signs everyone out. The frontend has no login page: `components/auth/AuthContext` (`AuthProvider`, `useAuth`) asks `/api/auth/me` on load, `AuthModal` signs in or up, and the header shows `UserMenu` (My documents, Sign out). Requests go through `lib/api/http.ts` (`apiRequest`, `ApiError`); `lib/auth/api.ts` and `lib/documents/api.ts` wrap the endpoints.
- **Saved documents**: `SaveDocumentButton` saves the open draft (state and conversation), or offers "Sign in to save" and saves once signed in. `DocumentsModal` lists, opens and deletes them. A 401 asks the user to sign in again; a save whose saved copy has gone is saved afresh.
- **Docker**: multi-stage Dockerfile (node:24-slim builds the frontend, python:3.12-slim + uv runs the backend) and docker-compose.yml (port 8000, optional .env, healthcheck, no volume). The six scripts in scripts/ run `docker compose up --build --detach --wait` / `docker compose down`.
- **Tests**: backend pytest (`cd backend && uv run pytest`; tests that call the real LLM run only with `uv run pytest -m live`; bcrypt is cut to 4 rounds in conftest.py), frontend vitest (`cd frontend && npm test`). Component tests that click or type opt into jsdom with a `// @vitest-environment jsdom` comment and use Testing Library with `frontend/test/fakeBackend.ts`, an in-memory API stubbed in as `fetch`; the rest render static markup in node. The brand colours are Tailwind tokens (`brand-yellow`, `brand-blue`, `brand-purple`, `brand-navy`, `brand-gray`) in globals.css.

Not built yet: data that survives a restart (the database and every account are recreated each time the container starts, as PL-7 allows), password reset, and rate limiting (`/api/chat` is open to signed-out visitors).

Notes:

- Next.js `cacheComponents` and `partialPrefetching` break the static export, so leave them off.
- The static export cannot proxy `/api` under `next dev` (port 3000), so test anything that calls the backend, such as the chat, through the backend on port 8000 (the scripts or `uv run uvicorn app.main:app`).
- Merge PRs with the `gh` CLI: the GitHub MCP token cannot merge (it returns 403).
- Branches are `feature/PL-<n>-<slug>`; commit subjects end with the Jira key, e.g. "... (PL-4)".
- To add or change a document, edit documents.json; no code changes are needed. `test_registry.py` checks each Key Term label against its template, and `parseTerms.test.ts` parses every template and checks its internal "Section X.Y" references.
- Chat replies are plain text: the assistant confirms what it recorded, then a blank line, then its next question (the user asked for this; `test_prompt.py` and the live tests check it). Reply style rules live in `documents/prompt.py`.
- Saved documents store the chat state as JSON. If documents.json later drops a document or Key Term a saved one uses, opening it returns a 500 with a readable `detail`; the list reads no JSON, so it still shows the document and it can be deleted.
- The password rules (8 characters minimum, 72 bytes maximum, for bcrypt) are in both `routers/auth.py` and `frontend/lib/auth/api.ts`: change them together.
- To protect a new endpoint, add `user: User = Depends(get_current_user)` and filter every query by `user.id`, answering 404 (not 403) for other users' rows. In tests, the `signed_in` fixture (conftest.py) and `sign_up` helper (helpers.py) give a client with the sign-in cookie.
- Anything async that loads into the open document must go through `lib/documents/draft.ts` and check `draft.version` (as `applyTurn` and `markSaved` do), so a late reply never lands in a document opened since.
- Shared UI lives in `components/ui`: button, input and error-box classes in `styles.ts`, inline SVG icons in `icons.tsx` (no icon library), and `Modal` plus `useEscapeKey` for any dialog or popup (Escape, focus trap, focus return). A dialog mounts its content each time it opens, so forms start empty without resetting state. Error text helpers (`errorText`, `badReply`, `GENERIC_ERROR`) are in `lib/api/http.ts`; the frontend shows a backend `detail` string verbatim, so keep it safe for users.
- jsdom tests: vitest globals are off, so each jsdom file calls `afterEach(cleanup)` (and `vi.unstubAllGlobals()` after stubbing `fetch`); jsdom has no `window.confirm`, so spy on it. Give a button whose label is partly hidden on small screens an `aria-label`, or its accessible name loses the hidden words.
- There is no CI, so before a PR run backend `uv run pytest`, and in frontend/ `npm test`, `npx eslint .`, `npx tsc --noEmit` and `npm run build`. After a dependency change, also check `docker compose up --build --detach --wait` and `docker compose down`. With no browser tool, headless Edge can screenshot the running app: `msedge --headless=new --window-size=1440,1000 --screenshot=<file>.png http://localhost:8000/`.
- Every document's parsed template is built into the home page (365 KB, 68 KB gzipped). If it grows much more, load the chosen document's template on demand instead.
