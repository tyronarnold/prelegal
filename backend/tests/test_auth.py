from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.auth import (
    COOKIE_NAME,
    TOKEN_LIFETIME,
    create_token,
    hash_password,
    new_token_key,
    read_token,
    verify_password,
)
from app.config import Settings
from app.db import connect
from app.main import create_app
from tests.helpers import PASSWORD, sign_up

KEY = new_token_key()
OTHER_KEY = new_token_key()

# ---- Passwords and tokens ----


def test_password_hashes_verify_only_the_right_password():
    hashed = hash_password("s3cret-password")
    assert hashed.startswith("$2")
    assert "s3cret-password" not in hashed
    assert verify_password("s3cret-password", hashed)
    assert not verify_password("wrong-password", hashed)


def test_the_same_password_hashes_differently_each_time():
    assert hash_password("s3cret-password") != hash_password("s3cret-password")


def test_verify_password_without_an_account_is_always_false():
    assert not verify_password("no account has this password", None)
    assert not verify_password("anything", None)


def test_tokens_carry_the_user_id():
    assert read_token(create_token(42, KEY), KEY) == 42


def test_tokens_signed_with_another_key_are_rejected():
    assert read_token(create_token(42, OTHER_KEY), KEY) is None


def test_expired_tokens_are_rejected():
    issued = datetime.now(UTC) - TOKEN_LIFETIME - timedelta(seconds=1)
    assert read_token(create_token(42, KEY, now=issued), KEY) is None


@pytest.mark.parametrize("token", ["", "not-a-token", "a.b.c"])
def test_malformed_tokens_are_rejected(token):
    assert read_token(token, KEY) is None


# ---- Sign up ----


def test_sign_up_signs_the_new_user_in(client):
    response = sign_up(client, email="  New@Example.com ")

    assert response.json() == {"email": "New@Example.com"}
    assert client.get("/api/auth/me").json() == {"email": "New@Example.com"}


def test_sign_up_sets_an_http_only_same_site_cookie(client):
    cookie = sign_up(client).headers["set-cookie"]

    assert cookie.startswith(f"{COOKIE_NAME}=")
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie
    assert "Path=/" in cookie
    assert "Secure" not in cookie


def test_the_cookie_is_secure_when_configured(tmp_path, static_dir):
    settings = Settings(db_path=tmp_path / "test.db", static_dir=static_dir, secure_cookies=True)
    with TestClient(create_app(settings), base_url="https://testserver") as client:
        assert "Secure" in sign_up(client).headers["set-cookie"]


def test_sign_up_stores_a_hash_not_the_password(client, settings):
    sign_up(client)

    conn = connect(settings.db_path)
    stored = conn.execute("SELECT password_hash FROM users").fetchone()[0]
    conn.close()
    assert PASSWORD not in stored
    assert verify_password(PASSWORD, stored)


def test_sign_up_refuses_an_email_that_is_taken_in_any_case(client):
    sign_up(client, email="someone@example.com")

    response = client.post(
        "/api/auth/signup", json={"email": "SOMEONE@example.com", "password": PASSWORD}
    )

    assert response.status_code == 409
    assert response.json() == {
        "detail": "An account with this email already exists. Sign in instead."
    }


@pytest.mark.parametrize(
    "body",
    [
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "", "password": PASSWORD},
        {"email": "a@b", "password": PASSWORD},
        {"email": "x" * 250 + "@example.com", "password": PASSWORD},
        {"email": "someone@example.com", "password": "short"},
        {"email": "someone@example.com", "password": "x" * 73},
        {"email": "someone@example.com", "password": "é" * 37},  # 74 bytes
        {"email": "someone@example.com"},
    ],
)
def test_sign_up_rejects_invalid_details(client, body):
    response = client.post("/api/auth/signup", json=body)

    assert response.status_code == 422
    assert COOKIE_NAME not in client.cookies


# ---- Sign in and out ----


def test_sign_in_with_the_right_password(client):
    sign_up(client, email="someone@example.com")
    client.cookies.clear()

    response = client.post(
        "/api/auth/signin", json={"email": "Someone@Example.com", "password": PASSWORD}
    )

    assert response.status_code == 200
    assert response.json() == {"email": "someone@example.com"}
    assert client.get("/api/auth/me").status_code == 200


@pytest.mark.parametrize(
    "email, password",
    [("someone@example.com", "wrong password"), ("nobody@example.com", PASSWORD)],
)
def test_sign_in_fails_the_same_way_for_a_wrong_password_or_unknown_email(client, email, password):
    sign_up(client, email="someone@example.com")
    client.cookies.clear()

    response = client.post("/api/auth/signin", json={"email": email, "password": password})

    assert response.status_code == 401
    assert response.json() == {"detail": "Incorrect email or password."}
    assert client.get("/api/auth/me").status_code == 401


def test_sign_out_removes_the_cookie(signed_in):
    response = signed_in.post("/api/auth/signout")

    assert response.status_code == 204
    assert f'{COOKIE_NAME}=""' in response.headers["set-cookie"]
    assert signed_in.get("/api/auth/me").status_code == 401


def test_sign_out_works_when_nobody_is_signed_in(client):
    assert client.post("/api/auth/signout").status_code == 204


# ---- Who is signed in ----


def test_me_without_a_cookie_is_401(client):
    response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert response.json() == {"detail": "Please sign in to continue."}


def test_me_rejects_a_forged_token(client):
    client.cookies.set(COOKIE_NAME, create_token(1, OTHER_KEY))
    assert client.get("/api/auth/me").status_code == 401


def test_me_rejects_a_token_for_a_user_who_does_not_exist(client):
    client.cookies.set(COOKIE_NAME, create_token(999, client.app.state.token_key))
    assert client.get("/api/auth/me").status_code == 401


def test_a_restart_signs_everyone_out(settings):
    # The database is recreated on start, so an old token must not match whoever signs up next
    # and is given the same user id.
    with TestClient(create_app(settings)) as first:
        sign_up(first, email="before@example.com")
        old_cookie = first.cookies[COOKIE_NAME]

    with TestClient(create_app(settings)) as second:
        sign_up(second, email="after@example.com")
        second.cookies.clear()
        second.cookies.set(COOKIE_NAME, old_cookie)
        assert second.get("/api/auth/me").status_code == 401
