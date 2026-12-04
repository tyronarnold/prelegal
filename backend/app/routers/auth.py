"""Sign up, sign in, sign out, and who is signed in."""

import re
import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, Field

from app.auth import (
    MAX_PASSWORD_BYTES,
    User,
    clear_session_cookie,
    get_current_user,
    hash_password,
    set_session_cookie,
    verify_password,
)
from app.db import get_connection

router = APIRouter(prefix="/api/auth")

# The frontend applies the same rules (frontend/lib/auth/api.ts).
MIN_PASSWORD_LENGTH = 8
MAX_EMAIL_LENGTH = 254

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_email(value: str) -> str:
    value = value.strip()
    if not _EMAIL.match(value):
        raise ValueError("Enter a valid email address.")
    return value


def _check_password_size(value: str) -> str:
    if len(value.encode()) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Use a password of at most {MAX_PASSWORD_BYTES} characters.")
    return value


Email = Annotated[str, Field(max_length=MAX_EMAIL_LENGTH), AfterValidator(_clean_email)]


class SignUpRequest(BaseModel):
    email: Email
    password: Annotated[str, Field(min_length=MIN_PASSWORD_LENGTH), AfterValidator(_check_password_size)]


class SignInRequest(BaseModel):
    email: Annotated[str, Field(max_length=MAX_EMAIL_LENGTH)]
    """Not checked for format: any email that is not registered just fails to sign in."""
    password: Annotated[str, Field(min_length=1), AfterValidator(_check_password_size)]


class UserResponse(BaseModel):
    email: str


@router.post("/signup", status_code=201)
def sign_up(
    body: SignUpRequest,
    request: Request,
    response: Response,
    conn: sqlite3.Connection = Depends(get_connection),
) -> UserResponse:
    """Creates an account and signs it in."""
    try:
        cursor = conn.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (body.email, hash_password(body.password)),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "An account with this email already exists. Sign in instead.")
    set_session_cookie(response, request, cursor.lastrowid)
    return UserResponse(email=body.email)


@router.post("/signin")
def sign_in(
    body: SignInRequest,
    request: Request,
    response: Response,
    conn: sqlite3.Connection = Depends(get_connection),
) -> UserResponse:
    """Signs in with an email (any case) and password."""
    row = conn.execute(
        "SELECT id, email, password_hash FROM users WHERE email = ?", (body.email.strip(),)
    ).fetchone()
    # Checked even when there is no such account, so both failures take as long (auth.py).
    if not verify_password(body.password, row["password_hash"] if row else None):
        raise HTTPException(401, "Incorrect email or password.")
    set_session_cookie(response, request, row["id"])
    return UserResponse(email=row["email"])


@router.post("/signout", status_code=204)
def sign_out(request: Request, response: Response) -> None:
    """Signs out by removing the sign-in cookie. Works whether or not anyone is signed in."""
    clear_session_cookie(response, request)


@router.get("/me")
def me(user: User = Depends(get_current_user)) -> UserResponse:
    """The signed-in user; 401 if nobody is."""
    return UserResponse(email=user.email)
