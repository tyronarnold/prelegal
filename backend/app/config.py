"""Runtime settings, read from environment variables."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Settings:
    db_path: Path
    """The SQLite database file. It is deleted and recreated each time the app starts."""
    static_dir: Path
    """The statically exported frontend (frontend/out) to serve at "/"."""
    secure_cookies: bool = False
    """Mark the sign-in cookie Secure (HTTPS only). Off by default for http://localhost."""


def get_settings() -> Settings:
    """Reads the settings from the environment; the defaults suit local development."""
    # Outside Docker, pick up the project's .env (for OPENROUTER_API_KEY). Variables that are
    # already set, such as those docker compose passes in, are left as they are.
    load_dotenv(BACKEND_DIR.parent / ".env")
    return Settings(
        db_path=Path(os.environ.get("PRELEGAL_DB_PATH", BACKEND_DIR / "prelegal.db")),
        static_dir=Path(
            os.environ.get("PRELEGAL_STATIC_DIR", BACKEND_DIR.parent / "frontend" / "out")
        ),
        secure_cookies=os.environ.get("PRELEGAL_SECURE_COOKIES", "").lower() in ("1", "true", "yes"),
    )
