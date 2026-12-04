from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.helpers import sign_up


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    """A stand-in for the exported frontend (frontend/out), with trailingSlash-style pages."""
    root = tmp_path / "static"
    (root / "about").mkdir(parents=True)
    (root / "fonts").mkdir()
    (root / "index.html").write_text("<p>app home</p>")
    (root / "404.html").write_text("<p>page not found</p>")
    (root / "about" / "index.html").write_text("<p>about page</p>")
    (root / "fonts" / "Test.ttf").write_bytes(b"\x00\x01\x00\x00")
    return root


@pytest.fixture
def settings(tmp_path: Path, static_dir: Path) -> Settings:
    return Settings(db_path=tmp_path / "data" / "test.db", static_dir=static_dir)


@pytest.fixture
def client(settings: Settings):
    # Entering the client runs the app's lifespan, which creates the database.
    with TestClient(create_app(settings)) as client:
        yield client


@pytest.fixture(autouse=True)
def fast_password_hashing(monkeypatch):
    """bcrypt's real cost makes each hash take a quarter of a second; tests use the cheapest."""
    monkeypatch.setattr("app.auth.BCRYPT_ROUNDS", 4)


@pytest.fixture
def signed_in(client: TestClient) -> TestClient:
    """The client, signed in as someone@example.com."""
    sign_up(client)
    return client
