"""Passwords, sign-in tokens and the signed-in user.

Passwords are hashed with bcrypt. Signing in gives the browser a JWT in an HttpOnly cookie, so
page scripts can never read it; it holds only the user's id and an expiry time.

The key that signs the tokens is made afresh each time the app starts (`new_token_key`), because
the database, and so every user id, is too: a token from before a restart must not let its holder
in as whoever signs up next and is given the same id.
"""

import secrets
import sqlite3
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, Response

from app.db import get_connection

COOKIE_NAME = "prelegal_session"
TOKEN_LIFETIME = timedelta(days=7)
_ALGORITHM = "HS256"

BCRYPT_ROUNDS = 12
"""bcrypt's cost: each extra round doubles the time a hash takes (tests lower it)."""

MAX_PASSWORD_BYTES = 72
"""bcrypt reads at most 72 bytes of a password, so longer ones are refused rather than cut short."""

# Checked against when no account has the email, so a sign-in takes as long whether or not the
# email is registered, and the time it takes cannot tell anyone which emails have accounts.
_DUMMY_HASH = bcrypt.hashpw(b"no account has this password", bcrypt.gensalt(BCRYPT_ROUNDS)).decode()

NOT_SIGNED_IN = "Please sign in to continue."


@dataclass(frozen=True)
class User:
    id: int
    email: str


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


def verify_password(password: str, password_hash: str | None) -> bool:
    """Whether `password` matches the hash. With no hash (no such account) it is always False, but
    takes as long as a real check. bcrypt compares the hashes in constant time."""
    matches = bcrypt.checkpw(password.encode(), (password_hash or _DUMMY_HASH).encode())
    return matches and password_hash is not None


def new_token_key() -> str:
    return secrets.token_urlsafe(32)


def create_token(user_id: int, key: str, now: datetime | None = None) -> str:
    issued = now or datetime.now(UTC)
    claims = {"sub": str(user_id), "iat": issued, "exp": issued + TOKEN_LIFETIME}
    return jwt.encode(claims, key, algorithm=_ALGORITHM)


def read_token(token: str, key: str) -> int | None:
    """The user id in a valid, unexpired token, or None."""
    try:
        claims = jwt.decode(token, key, algorithms=[_ALGORITHM], options={"require": ["sub", "exp"]})
        return int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


def set_session_cookie(response: Response, request: Request, user_id: int) -> None:
    token = create_token(user_id, request.app.state.token_key)
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=int(TOKEN_LIFETIME.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=request.app.state.settings.secure_cookies,
        path="/",
    )


def clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(
        COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=request.app.state.settings.secure_cookies,
        path="/",
    )


def find_user(conn: sqlite3.Connection, user_id: int) -> User | None:
    row = conn.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
    return User(id=row["id"], email=row["email"]) if row else None


def get_current_user(
    request: Request, conn: sqlite3.Connection = Depends(get_connection)
) -> User:
    """FastAPI dependency: the signed-in user, or a 401 response if nobody is signed in."""
    token = request.cookies.get(COOKIE_NAME)
    user_id = read_token(token, request.app.state.token_key) if token else None
    user = find_user(conn, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(401, NOT_SIGNED_IN)
    return user
