"""The Prelegal app: the JSON API under /api, and the static frontend at every other path."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import Settings, get_settings
from app.db import reset_database
from app.routers import chat, health

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    reset_database(app.state.settings.db_path)
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    app = FastAPI(title="Prelegal", lifespan=lifespan)
    app.state.settings = settings or get_settings()

    app.include_router(health.router)
    app.include_router(chat.router)

    # Unknown API paths answer with JSON rather than falling through to the frontend's 404 page.
    @app.api_route(
        "/api/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        include_in_schema=False,
    )
    def api_not_found(path: str):
        return JSONResponse({"detail": "Not Found"}, status_code=404)

    # Mounted last so that every API route above takes precedence over the static files.
    static_dir = app.state.settings.static_dir
    if static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
    else:
        logger.warning("Frontend build not found at %s; serving the API only.", static_dir)

    return app


app = create_app()
