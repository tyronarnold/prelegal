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

-- A user's saved documents. `state` (the chat's ChatState) and `messages` (the chat transcript)
-- are JSON; `document_type` and `title` are copied out of the state for listing.
CREATE TABLE documents (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    document_type TEXT    NOT NULL,
    title         TEXT    NOT NULL,
    state         TEXT    NOT NULL,
    messages      TEXT    NOT NULL,
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX documents_by_user ON documents (user_id, updated_at DESC);
"""

# SQLite keeps journal and write-ahead-log files beside the database; a fresh start removes them too.
_SIDECAR_SUFFIXES = ("-journal", "-wal", "-shm")


def connect(path: Path) -> sqlite3.Connection:
    # FastAPI may open, use and close a request's connection on different worker threads; that is
    # safe because each request has its own connection and never uses it from two threads at once.
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    # SQLite enforces REFERENCES (and ON DELETE CASCADE) only when asked, per connection.
    conn.execute("PRAGMA foreign_keys = ON")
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
