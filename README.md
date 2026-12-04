# prelegal

A platform for drafting common legal agreements. Chat with an AI assistant about what you need. It picks the right agreement and fills in the terms and both parties' details. The agreement updates as you chat, and you can save it to your account and download it as a PDF.

## Status

✅ **Complete.** Every planned feature is built and tested (Jira PL-2 to PL-7, finished December 4, 2026). See [Limitations](#limitations) for what is deliberately out of scope.

## Features

- **AI drafting chat.** Describe what you need and the assistant suggests the right document. It then asks for the terms and the parties' details, and records each answer in the document. If you ask for a document Prelegal does not draft, the assistant says so and offers the closest one it does.
- **Live preview.** The agreement appears beside the chat and updates as you answer. Terms still blank are highlighted, with a count of how many are left.
- **PDF download.** Download the finished agreement, Cover Page and Standard Terms, as a PDF.
- **Accounts.** Sign up and sign in from the header. You can draft without an account; saving needs one.
- **Saved documents.** Save a document with its conversation. Under **My documents** you can reopen any saved document, keep chatting to change it, download it again, or delete it.
- **Draft disclaimer.** Every document is marked as a draft for legal review: above the preview, on every PDF page, and in the page footer.

### Documents Prelegal can draft

All are [Common Paper](https://github.com/CommonPaper) standard agreements (CC BY 4.0):

| Document                        | Parties              |
| ------------------------------- | -------------------- |
| Mutual Non-Disclosure Agreement | Party 1 and Party 2  |
| Cloud Service Agreement         | Customer, Provider   |
| Data Processing Agreement       | Customer, Provider   |
| Design Partner Agreement        | Partner, Provider    |
| Pilot Agreement                 | Customer, Provider   |
| Professional Services Agreement | Customer, Provider   |
| Partnership Agreement           | Company, Partner     |
| Business Associate Agreement    | Company, Provider    |
| Service Level Agreement         | Customer, Provider   |
| Software License Agreement      | Customer, Provider   |
| AI Addendum                     | Customer, Provider   |

## Running Prelegal

Prelegal runs in a single Docker container. You need:

1. [Docker](https://docs.docker.com/get-docker/), running.
2. An [OpenRouter](https://openrouter.ai/) API key, for the AI assistant. Put it in a `.env` file in the project root:

   ```bash
   OPENROUTER_API_KEY=your-key-here
   ```

   Without a key the app still starts and you can sign up and look around, but the chat replies that the assistant is not set up yet.

Start and stop it with the script for your platform:

| Platform | Start                          | Stop                          |
| -------- | ------------------------------ | ----------------------------- |
| macOS    | `scripts/start-mac.sh`         | `scripts/stop-mac.sh`         |
| Linux    | `scripts/start-linux.sh`       | `scripts/stop-linux.sh`       |
| Windows  | `scripts\start-windows.ps1`    | `scripts\stop-windows.ps1`    |

Then open http://localhost:8000.

### Settings

The container reads these from `.env`. Docker passes the file in when the container runs; it is never copied into the image.

| Variable                  | Purpose                                                                  | Default                         |
| ------------------------- | ------------------------------------------------------------------------ | ------------------------------- |
| `OPENROUTER_API_KEY`      | The AI assistant's key (the chat uses Claude Haiku 5.5 on Cerebras).     | none: the chat is unavailable   |
| `PRELEGAL_SECURE_COOKIES` | Set to `true` when serving over HTTPS, to mark the sign-in cookie Secure. | off, for http://localhost       |
| `PRELEGAL_DB_PATH`        | Where the SQLite database is kept.                                       | `/app/data/prelegal.db` in Docker |
| `PRELEGAL_STATIC_DIR`     | The exported frontend to serve.                                          | `/app/frontend/out` in Docker   |

## How it works

- **Frontend** (`frontend/`): a Next.js app exported as static files. Templates, the document list and PDF font data are read at build time. The preview and the PDF are built in the browser.
- **Backend** (`backend/`): a FastAPI app (a [uv](https://docs.astral.sh/uv/) project). It serves the API under `/api` and the exported frontend at every other path.
  - The chat sends the conversation and the document's current fields to the LLM through LiteLLM and OpenRouter, with Structured Outputs. The reply comes back as validated field updates.
  - Passwords are hashed with bcrypt. Sign-in is a JWT in an HttpOnly cookie.
  - Users, and documents saved as JSON, are stored in SQLite.

### API

| Method and path                                      | Purpose                                                        |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| `GET /api/health`                                    | Whether the app and its database are up.                       |
| `POST /api/chat`                                     | One chat turn: the assistant's reply and the updated document. |
| `POST /api/auth/signup`, `/signin`, `/signout`       | Create an account, sign in, sign out.                          |
| `GET /api/auth/me`                                   | Who is signed in (401 if nobody is).                           |
| `GET`, `POST /api/documents`                         | List or save the signed-in user's documents.                   |
| `GET`, `PUT`, `DELETE /api/documents/{id}`           | Open, update or delete one of them.                            |

### Project layout

- `frontend/` – the Next.js app (`npm run build` writes the static files to `frontend/out`).
  - `components/workspace/` – the page: header, chat, preview and dialogs.
  - `components/` – the chat, document, auth, documents and layout components, and shared UI in `ui/`.
  - `lib/` – the API clients, template parsing, filling in documents, and the open draft.
- `backend/` – the FastAPI app.
  - `app/routers/` – the `health`, `chat`, `auth` and `documents` endpoints.
  - `app/documents/` – the chat state, prompt, and field validation for each document.
  - `app/auth.py`, `app/db.py`, `app/llm.py` – sign-in, the database, and the one place that calls the LLM.
- `templates/` – the Common Paper agreement templates, listed in `catalog.json`.
- `documents.json` – the documents Prelegal drafts: for each, its two party roles and the Key Terms the assistant asks for. The frontend build and the backend both read it. To add or change a document, edit this file; no code changes are needed.
- `scripts/` – start and stop scripts.

## Development

```bash
# Frontend: tests, lint, type check and static build
cd frontend
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build

# Backend: tests, then the backend serving the frontend build at http://localhost:8000
cd backend
uv run pytest
uv run pytest -m live    # optional: tests that call the real LLM (needs OPENROUTER_API_KEY)
uv run uvicorn app.main:app --reload
```

When run outside Docker, the backend serves `frontend/out` and keeps its database at `backend/prelegal.db`. Set `PRELEGAL_STATIC_DIR` and `PRELEGAL_DB_PATH` to change either. `next dev` cannot proxy `/api`, so try anything that calls the backend, such as the chat, through the backend on port 8000.

## Limitations

- **Data lasts until the next restart.** The database, with every account and saved document, is created from scratch each time the app starts, and a restart signs everyone out.
- **No password reset, email verification or rate limiting.** The chat is open to visitors who are not signed in.
- **Drafts, not legal advice.** Documents created with Prelegal are drafts for review. Have a qualified lawyer review every document before you sign or rely on it.

## License

Prelegal is released under the [MIT License](LICENSE). The agreement templates are from [Common Paper](https://github.com/CommonPaper), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
