import sqlite3
import threading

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


def test_reset_creates_parent_directory_and_tables(tmp_path):
    path = tmp_path / "nested" / "dir" / "app.db"
    reset_database(path)

    conn = connect(path)
    users = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
    docs = {row["name"] for row in conn.execute("PRAGMA table_info(documents)")}
    conn.close()
    assert users == {"id", "email", "password_hash", "created_at"}
    assert docs == {
        "id", "user_id", "document_type", "title", "state", "messages", "created_at", "updated_at"
    }


def insert_document(conn: sqlite3.Connection, user_id: int) -> None:
    conn.execute(
        "INSERT INTO documents (user_id, document_type, title, state, messages) "
        "VALUES (?, 'pilot', 'Pilot Agreement', '{}', '[]')",
        (user_id,),
    )
    conn.commit()


def test_documents_must_belong_to_a_user(tmp_path):
    path = tmp_path / "app.db"
    reset_database(path)
    conn = connect(path)
    with pytest.raises(sqlite3.IntegrityError):
        insert_document(conn, user_id=999)
    conn.close()


def test_deleting_a_user_deletes_their_documents(tmp_path):
    path = tmp_path / "app.db"
    reset_database(path)
    conn = connect(path)
    insert_user(conn, "a@example.com")
    insert_document(conn, user_id=1)

    conn.execute("DELETE FROM users WHERE id = 1")
    conn.commit()

    assert conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0] == 0
    conn.close()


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


def test_a_connection_can_be_used_and_closed_on_another_thread(tmp_path):
    # FastAPI may run a request's dependency setup, endpoint and teardown on different threads.
    path = tmp_path / "app.db"
    reset_database(path)
    conn = connect(path)
    errors: list[Exception] = []

    def use_and_close():
        try:
            check_database(conn)
            conn.close()
        except Exception as error:  # noqa: BLE001 - reported to the test below
            errors.append(error)

    worker = threading.Thread(target=use_and_close)
    worker.start()
    worker.join()
    assert errors == []
