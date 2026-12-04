from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_root_serves_the_frontend_index(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "app home" in response.text


def test_directory_pages_are_served_with_and_without_trailing_slash(client):
    assert "about page" in client.get("/about/").text
    # Without the slash, the static files redirect to the directory form of the URL.
    response = client.get("/about")
    assert response.status_code == 200
    assert "about page" in response.text


def test_fonts_are_served_from_the_site_root(client):
    response = client.get("/fonts/Test.ttf")
    assert response.status_code == 200
    assert response.content == b"\x00\x01\x00\x00"


def test_unknown_page_serves_the_frontend_404_page(client):
    response = client.get("/no-such-page")
    assert response.status_code == 404
    assert "page not found" in response.text


def test_unknown_api_path_returns_json_404(client):
    for method in ("get", "post", "delete"):
        response = getattr(client, method)("/api/does-not-exist")
        assert response.status_code == 404
        assert response.json() == {"detail": "Not Found"}


def test_app_runs_without_a_frontend_build(tmp_path):
    settings = Settings(db_path=tmp_path / "test.db", static_dir=tmp_path / "missing")
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/").status_code == 404
