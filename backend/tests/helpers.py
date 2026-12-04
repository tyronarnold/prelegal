"""Shared test data and builders."""

from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.documents.conversation import ChatReply
from app.documents.terms import TermsUpdate, TermValue

BLANK_PARTY = {"name": "", "title": "", "company": "", "noticeAddress": ""}


def blank_nda_fields() -> dict:
    """The Mutual NDA's fields as the frontend first sends them, before the user has said anything."""
    return {
        "purpose": "Evaluating a business relationship.",
        "effectiveDate": "",
        "mndaTerm": "expires",
        "mndaTermYears": 1,
        "confidentialityTerm": "years",
        "confidentialityYears": 1,
        "governingLaw": "",
        "jurisdiction": "",
        "modifications": "",
        "parties": [dict(BLANK_PARTY), dict(BLANK_PARTY)],
    }


def initial_state(**overrides) -> dict:
    """The chat state as the frontend first sends it: no document chosen yet."""
    terms = {"values": {}, "parties": [dict(BLANK_PARTY), dict(BLANK_PARTY)]}
    return {"documentId": None, "nda": blank_nda_fields(), "terms": terms} | overrides


def unchanged[M: BaseModel](model: type[M], **changes) -> M:
    """An LLM update of type `model` that changes nothing apart from `changes` (null = unchanged)."""
    return model(**{name: None for name in model.model_fields} | changes)


def terms_update(values: dict[str, str] | None = None, **parties) -> TermsUpdate:
    """The LLM's changes to Key Terms (by id) and, optionally, party1 / party2."""
    changes = [TermValue(id=key, value=value) for key, value in (values or {}).items()]
    return unchanged(TermsUpdate, values=changes, **parties)


def chat_reply(text: str = "OK", document=None, nda=None, terms=None) -> ChatReply:
    return ChatReply(reply=text, document=document, nda=nda, terms=terms)


PASSWORD = "correct horse battery"


def sign_up(client: TestClient, email: str = "someone@example.com", password: str = PASSWORD):
    """Signs up (and so signs in) on `client`, which keeps the sign-in cookie for later requests."""
    response = client.post("/api/auth/signup", json={"email": email, "password": password})
    assert response.status_code == 201, response.text
    return response
