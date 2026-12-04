"""The SQLite database, created from scratch each time the app starts."""

import sqlite3
from collections.abc import Iterator
from pathlib import Path

from fastapi import Request

SCHEMA = """
CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
"""

# SQLite keeps journal and write-ahead-log files beside the database; a fresh start removes them too.
_SIDECAR_SUFFIXES = ("-journal", "-wal", "-shm")


def connect(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def reset_database(path: Path) -> None:
    """Deletes any existing database at `path` and creates an empty one with the schema."""
    path.parent.mkdir(parents=True, exist_ok=True)
    for file in (path, *(path.with_name(path.name + s) for s in _SIDECAR_SUFFIXES)):
        file.unlink(missing_ok=True)
    conn = connect(path)
    try:
        conn.executescript(SCHEMA)
    finally:
        conn.close()


def check_database(conn: sqlite3.Connection) -> None:
    """Raises sqlite3.Error unless the database is reachable and has the users table."""
    conn.execute("SELECT 1 FROM users LIMIT 1").fetchall()


def get_connection(request: Request) -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: a connection for the current request, closed afterwards."""
    conn = connect(request.app.state.settings.db_path)
    try:
        yield conn
    finally:
        conn.close()
