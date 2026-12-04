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

Done (PL-2, PL-3, PL-4):

- **Templates**: Common Paper templates in templates/, listed in catalog.json.
- **Mutual NDA Creator**: form, live preview and PDF download (frontend/components/nda, frontend/lib/nda). The only document type so far; it uses a form, not AI chat. Templates are read at build time by the server component in `app/(app)/page.tsx`.
- **Backend**: FastAPI in backend/app (`create_app()` factory in main.py, settings in config.py, SQLite in db.py, routers in routers/). On startup it recreates the database with a `users` table (id, email unique case-insensitive, password_hash, created_at). Only endpoint: `GET /api/health`. Unknown `/api/*` paths return JSON 404; the static frontend is mounted last at `/`.
- **Fake login**: `/login/` accepts any non-empty email and password; only the email is kept in localStorage. `SessionGate` guards the `(app)` and `(auth)` route groups. All session access goes through `lib/auth/session.ts` and `useSession`, so real auth replaces only those.
- **Docker**: multi-stage Dockerfile (node:24-slim builds the frontend, python:3.12-slim + uv runs the backend) and docker-compose.yml (port 8000, optional .env, healthcheck, no volume). The six scripts in scripts/ run `docker compose up --build --detach --wait` / `docker compose down`.
- **Tests**: backend pytest (`cd backend && uv run pytest`), frontend vitest (`cd frontend && npm test`). The brand colours are Tailwind tokens (`brand-yellow`, `brand-blue`, `brand-purple`, `brand-navy`, `brand-gray`) in globals.css.

Not built yet: real sign up and sign in (no auth endpoints), AI chat, the other document types, and document persistence.

Notes:

- Next.js `cacheComponents` and `partialPrefetching` break the static export, so leave them off.
- Branches are `feature/PL-<n>-<slug>`; commit subjects end with the Jira key, e.g. "... (PL-4)".
