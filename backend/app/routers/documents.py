"""The signed-in user's saved documents: save, list, open, update and delete.

A saved document is the chat's state (which document, and its fields) and the conversation that
produced it, so it can be reopened, chatted about further, and downloaded again. Each user sees
only their own documents; anyone else's answer 404, as if they did not exist.
"""

import json
import logging
import sqlite3
from typing import Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, TypeAdapter, ValidationError, model_validator

from app.auth import User, get_current_user
from app.db import get_connection
from app.documents.conversation import ChatState
from app.documents.registry import NDA_ID, documents
from app.routers.chat import ChatMessage

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents")

MAX_SAVED_MESSAGES = 1000
"""A saved conversation can be longer than one chat request (MAX_MESSAGES), but not unbounded."""

_messages_adapter = TypeAdapter(list[ChatMessage])

NOT_FOUND = "Document not found."
UNREADABLE = "This document could not be opened. Its saved data is damaged or out of date."


class SaveDocumentRequest(BaseModel):
    state: ChatState
    """The chat's state. Its documentId must be one of the documents Prelegal drafts."""
    messages: list[ChatMessage] = Field(max_length=MAX_SAVED_MESSAGES)
    """The conversation, oldest first."""

    @model_validator(mode="after")
    def has_chosen_a_document(self) -> Self:
        if self.state.documentId is None:
            raise ValueError("Choose a document before saving it.")
        return self


class DocumentSummary(BaseModel):
    id: int
    documentType: str
    """The document's id in documents.json, e.g. "mutual-nda"."""
    title: str
    """e.g. "Pilot Agreement: Acme Inc & Beta LLC"."""
    createdAt: str
    updatedAt: str


class SavedDocument(DocumentSummary):
    state: ChatState
    messages: list[ChatMessage]


def document_title(state: ChatState) -> str:
    """The document's name, then the parties' companies once they are known."""
    name = documents()[state.documentId].name
    parties = state.nda.parties if state.documentId == NDA_ID else state.terms.parties
    companies = [party.company for party in parties if party.company]
    return f"{name}: {' & '.join(companies)}" if companies else name


def _summary(row: sqlite3.Row) -> DocumentSummary:
    return DocumentSummary(
        id=row["id"],
        documentType=row["document_type"],
        title=row["title"],
        createdAt=row["created_at"],
        updatedAt=row["updated_at"],
    )


def _find(conn: sqlite3.Connection, user: User, document_id: int) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM documents WHERE id = ? AND user_id = ?", (document_id, user.id)
    ).fetchone()
    if row is None:
        raise HTTPException(404, NOT_FOUND)
    return row


def _columns(body: SaveDocumentRequest) -> tuple[str, str, str, str]:
    """document_type, title, state and messages, as stored."""
    return (
        body.state.documentId,
        document_title(body.state),
        body.state.model_dump_json(),
        json.dumps([message.model_dump() for message in body.messages]),
    )


def _saved(row: sqlite3.Row) -> SavedDocument:
    """The stored row as a document, or a 500 if its JSON no longer reads, for example because a
    document or Key Term it uses has since been removed from documents.json."""
    try:
        state = ChatState.model_validate_json(row["state"])
        messages = _messages_adapter.validate_json(row["messages"])
    except ValidationError:
        logger.exception("Saved document %s could not be read.", row["id"])
        raise HTTPException(500, UNREADABLE)
    return SavedDocument(**_summary(row).model_dump(), state=state, messages=messages)


@router.get("")
def list_documents(
    user: User = Depends(get_current_user), conn: sqlite3.Connection = Depends(get_connection)
) -> list[DocumentSummary]:
    """The user's documents, most recently changed first. Reads no JSON, so a damaged document is
    still listed (and can be deleted)."""
    rows = conn.execute(
        "SELECT id, document_type, title, created_at, updated_at FROM documents "
        "WHERE user_id = ? ORDER BY updated_at DESC, id DESC",
        (user.id,),
    ).fetchall()
    return [_summary(row) for row in rows]


@router.post("", status_code=201)
def save_document(
    body: SaveDocumentRequest,
    user: User = Depends(get_current_user),
    conn: sqlite3.Connection = Depends(get_connection),
) -> SavedDocument:
    """Saves a new document for the user."""
    cursor = conn.execute(
        "INSERT INTO documents (user_id, document_type, title, state, messages) "
        "VALUES (?, ?, ?, ?, ?)",
        (user.id, *_columns(body)),
    )
    conn.commit()
    return _saved(_find(conn, user, cursor.lastrowid))


@router.get("/{document_id}")
def get_document(
    document_id: int,
    user: User = Depends(get_current_user),
    conn: sqlite3.Connection = Depends(get_connection),
) -> SavedDocument:
    """One of the user's documents, with its state and conversation."""
    return _saved(_find(conn, user, document_id))


@router.put("/{document_id}")
def update_document(
    document_id: int,
    body: SaveDocumentRequest,
    user: User = Depends(get_current_user),
    conn: sqlite3.Connection = Depends(get_connection),
) -> SavedDocument:
    """Replaces one of the user's documents with a newer state and conversation."""
    _find(conn, user, document_id)
    conn.execute(
        "UPDATE documents SET document_type = ?, title = ?, state = ?, messages = ?, "
        "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
        (*_columns(body), document_id),
    )
    conn.commit()
    return _saved(_find(conn, user, document_id))


@router.delete("/{document_id}", status_code=204)
def delete_document(
    document_id: int,
    user: User = Depends(get_current_user),
    conn: sqlite3.Connection = Depends(get_connection),
) -> None:
    """Deletes one of the user's documents."""
    _find(conn, user, document_id)
    conn.execute("DELETE FROM documents WHERE id = ?", (document_id,))
    conn.commit()
