import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import check_database, connect, reset_database
from app.main import create_app


def insert_user(conn: sqlite3.Connection, email: str) -> None:
    conn.execute("INSERT INTO users (email, password_hash) VALUES (?, ?)", (email, "hash"))
    conn.commit()


def count_users(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]


def test_reset_creates_parent_directory_and_users_table(tmp_path):
    path = tmp_path / "nested" / "dir" / "app.db"
    reset_database(path)

    conn = connect(path)
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
    conn.close()
    assert columns == {"id", "email", "password_hash", "created_at"}


def test_reset_discards_existing_data_and_sidecar_files(tmp_path):
    path = tmp_path / "app.db"
    reset_database(path)
    conn = connect(path)
    insert_user(conn, "a@example.com")
    conn.close()
    stale_journal = tmp_path / "app.db-journal"
    stale_journal.write_bytes(b"stale")

    reset_database(path)

    conn = connect(path)
    assert count_users(conn) == 0
    conn.close()
    assert not stale_journal.exists()


def test_emails_are_unique_ignoring_case(tmp_path):
    path = tmp_path / "app.db"
    reset_database(path)
    conn = connect(path)
    insert_user(conn, "Someone@Example.com")
    with pytest.raises(sqlite3.IntegrityError):
        insert_user(conn, "someone@example.com")
    conn.close()


def test_check_database_fails_without_users_table(tmp_path):
    conn = connect(tmp_path / "empty.db")
    with pytest.raises(sqlite3.Error):
        check_database(conn)
    conn.close()


def test_app_startup_recreates_the_database(settings: Settings):
    with TestClient(create_app(settings)):
        conn = connect(settings.db_path)
        insert_user(conn, "a@example.com")
        conn.close()

    # A second start (like the container coming up again) begins with an empty database.
    with TestClient(create_app(settings)):
        conn = connect(settings.db_path)
        assert count_users(conn) == 0
        conn.close()
