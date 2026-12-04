# prelegal
A platform for drafting common legal agreements

## Status

🚧 **In progress.** This project is under active development and is expected to be completed by **December 7, 2026**. Features, documentation, and setup instructions will be added as development continues.

## Running Prelegal

Prelegal runs in a single Docker container. With [Docker](https://docs.docker.com/get-docker/) running, start it with the script for your platform:

| Platform | Start                          | Stop                          |
| -------- | ------------------------------ | ----------------------------- |
| macOS    | `scripts/start-mac.sh`         | `scripts/stop-mac.sh`         |
| Linux    | `scripts/start-linux.sh`       | `scripts/stop-linux.sh`       |
| Windows  | `scripts\start-windows.ps1`    | `scripts\stop-windows.ps1`    |

Then open http://localhost:8000. You can draft a document straight away; create an account to save your documents and come back to them. The database starts empty each time the app starts, so accounts and saved documents last only until the next restart.

The container reads settings such as `OPENROUTER_API_KEY` from a `.env` file in the project root, if there is one. Its SQLite database is created from scratch each time the container starts, so no data is kept between runs.

## Project layout

- `frontend/` – Next.js app, exported as static files (`npm run build` writes them to `frontend/out`).
- `backend/` – FastAPI app (a [uv](https://docs.astral.sh/uv/) project) that serves the API under `/api` and the exported frontend at every other path.
- `templates/` – the Common Paper agreement templates, listed in `catalog.json`.
- `documents.json` – the documents Prelegal can draft: for each, its two party roles and the Key Terms the assistant asks for. The frontend build and the backend both read it.
- `scripts/` – start and stop scripts.

## Development

```bash
# Frontend tests, lint and static build
cd frontend
npm ci
npm test
npm run lint
npm run build

# Backend tests, then the backend serving the frontend build at http://localhost:8000
cd backend
uv run pytest
uv run uvicorn app.main:app --reload
```

When run outside Docker, the backend serves `frontend/out` and keeps its database at `backend/prelegal.db`; set `PRELEGAL_STATIC_DIR` and `PRELEGAL_DB_PATH` to change either.
