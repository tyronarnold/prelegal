import pytest

from app.db import connect
from app.documents.conversation import ChatState
from app.routers.documents import MAX_SAVED_MESSAGES, document_title
from tests.helpers import BLANK_PARTY, blank_nda_fields, initial_state, sign_up

CONVERSATION = [
    {"role": "user", "content": "I need a pilot agreement with Beta LLC."},
    {"role": "assistant", "content": "A Pilot Agreement it is.\n\nWho is the customer?"},
]


def pilot_state(customer: str = "", provider: str = "Beta LLC") -> dict:
    parties = [BLANK_PARTY | {"company": customer}, BLANK_PARTY | {"company": provider}]
    terms = {"values": {"pilotPeriod": "90 days"}, "parties": parties}
    return initial_state(documentId="pilot", terms=terms)


def save(client, state: dict | None = None, messages: list | None = None):
    body = {"state": state or pilot_state(), "messages": CONVERSATION if messages is None else messages}
    return client.post("/api/documents", json=body)


# ---- Titles ----


def test_title_is_the_document_name_and_known_companies():
    assert document_title(ChatState.model_validate(pilot_state("Acme Inc"))) == (
        "Pilot Agreement: Acme Inc & Beta LLC"
    )
    assert document_title(ChatState.model_validate(pilot_state(provider=""))) == "Pilot Agreement"


def test_nda_title_uses_the_nda_parties():
    nda = blank_nda_fields()
    nda["parties"][1]["company"] = "Globex"
    state = ChatState.model_validate(initial_state(documentId="mutual-nda", nda=nda))
    assert document_title(state) == "Mutual Non-Disclosure Agreement: Globex"


# ---- Signed out ----


@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/api/documents"),
        ("post", "/api/documents"),
        ("get", "/api/documents/1"),
        ("put", "/api/documents/1"),
        ("delete", "/api/documents/1"),
    ],
)
def test_documents_need_a_signed_in_user(client, method, path):
    kwargs = {"json": {"state": pilot_state(), "messages": []}} if method in ("post", "put") else {}
    response = getattr(client, method)(path, **kwargs)

    assert response.status_code == 401
    assert response.json() == {"detail": "Please sign in to continue."}


# ---- Save, list, open, update, delete ----


def test_save_returns_the_saved_document(signed_in):
    response = save(signed_in)

    assert response.status_code == 201
    body = response.json()
    assert body["id"] == 1
    assert body["documentType"] == "pilot"
    assert body["title"] == "Pilot Agreement: Beta LLC"
    assert body["state"] == pilot_state()
    assert body["messages"] == CONVERSATION
    assert body["createdAt"] == body["updatedAt"]


def test_saved_documents_reopen_exactly_as_saved(signed_in):
    document_id = save(signed_in).json()["id"]

    response = signed_in.get(f"/api/documents/{document_id}")

    assert response.status_code == 200
    assert response.json()["state"] == pilot_state()
    assert response.json()["messages"] == CONVERSATION


def test_list_shows_summaries_most_recently_changed_first(signed_in):
    first = save(signed_in).json()["id"]
    second = save(signed_in, initial_state(documentId="mutual-nda")).json()["id"]
    signed_in.put(f"/api/documents/{first}", json={"state": pilot_state("Acme"), "messages": []})

    listed = signed_in.get("/api/documents").json()

    assert [entry["id"] for entry in listed] == [first, second]
    assert listed[0]["title"] == "Pilot Agreement: Acme & Beta LLC"
    assert listed[1] | {"createdAt": "", "updatedAt": ""} == {
        "id": second,
        "documentType": "mutual-nda",
        "title": "Mutual Non-Disclosure Agreement",
        "createdAt": "",
        "updatedAt": "",
    }
    assert "state" not in listed[0]


def test_list_is_empty_for_a_new_user(signed_in):
    assert signed_in.get("/api/documents").json() == []


def test_update_replaces_the_state_messages_and_title(signed_in):
    saved = save(signed_in).json()
    messages = [*CONVERSATION, {"role": "user", "content": "The customer is Acme."}]

    response = signed_in.put(
        f"/api/documents/{saved['id']}", json={"state": pilot_state("Acme"), "messages": messages}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Pilot Agreement: Acme & Beta LLC"
    assert body["messages"] == messages
    assert body["createdAt"] == saved["createdAt"]
    assert body["updatedAt"] > saved["updatedAt"]


def test_update_can_switch_the_document_type(signed_in):
    document_id = save(signed_in).json()["id"]

    response = signed_in.put(
        f"/api/documents/{document_id}",
        json={"state": initial_state(documentId="csa"), "messages": CONVERSATION},
    )

    assert response.json()["documentType"] == "csa"
    assert response.json()["title"] == "Cloud Service Agreement"


def test_delete_removes_the_document(signed_in):
    document_id = save(signed_in).json()["id"]

    response = signed_in.delete(f"/api/documents/{document_id}")

    assert response.status_code == 204
    assert response.content == b""
    assert signed_in.get(f"/api/documents/{document_id}").status_code == 404
    assert signed_in.get("/api/documents").json() == []


@pytest.mark.parametrize("method", ["get", "put", "delete"])
def test_missing_documents_are_404(signed_in, method):
    kwargs = {"json": {"state": pilot_state(), "messages": []}} if method == "put" else {}
    response = getattr(signed_in, method)("/api/documents/404", **kwargs)

    assert response.status_code == 404
    assert response.json() == {"detail": "Document not found."}


# ---- Each user sees only their own documents ----


def test_users_cannot_see_change_or_delete_each_others_documents(client):
    sign_up(client, email="owner@example.com")
    document_id = save(client).json()["id"]
    client.cookies.clear()
    sign_up(client, email="other@example.com")

    assert client.get("/api/documents").json() == []
    assert client.get(f"/api/documents/{document_id}").status_code == 404
    update = {"state": pilot_state("Hijacked"), "messages": []}
    assert client.put(f"/api/documents/{document_id}", json=update).status_code == 404
    assert client.delete(f"/api/documents/{document_id}").status_code == 404

    client.cookies.clear()
    client.post("/api/auth/signin", json={"email": "owner@example.com", "password": "correct horse battery"})
    assert client.get(f"/api/documents/{document_id}").json()["title"] == "Pilot Agreement: Beta LLC"


# ---- Validation ----


@pytest.mark.parametrize(
    "body",
    [
        {"state": initial_state(), "messages": []},  # no document chosen yet
        {"state": initial_state(documentId="employment-contract"), "messages": []},
        {"state": pilot_state(), "messages": [{"role": "system", "content": "Hi"}]},
        {"state": pilot_state(), "messages": [{"role": "user", "content": ""}]},
        {"state": pilot_state(), "messages": [{"role": "user", "content": "Hi"}] * (MAX_SAVED_MESSAGES + 1)},
        {"state": pilot_state()},
        {"messages": []},
    ],
)
def test_save_rejects_invalid_documents(signed_in, body):
    response = signed_in.post("/api/documents", json=body)

    assert response.status_code == 422
    assert signed_in.get("/api/documents").json() == []


def test_save_accepts_an_empty_conversation(signed_in):
    assert save(signed_in, messages=[]).status_code == 201


# ---- Damaged data ----


@pytest.mark.parametrize(
    "column, value",
    [
        ("state", "{not json"),
        ("state", '{"documentId": "retired-document", "nda": {}, "terms": {}}'),
        ("messages", "[{"),
        ("messages", '[{"role": "robot", "content": "Hi"}]'),
    ],
)
def test_a_damaged_document_gives_a_json_error_but_can_still_be_listed_and_deleted(
    signed_in, settings, column, value
):
    document_id = save(signed_in).json()["id"]
    conn = connect(settings.db_path)
    conn.execute(f"UPDATE documents SET {column} = ? WHERE id = ?", (value, document_id))
    conn.commit()
    conn.close()

    response = signed_in.get(f"/api/documents/{document_id}")

    assert response.status_code == 500
    assert response.json() == {
        "detail": "This document could not be opened. Its saved data is damaged or out of date."
    }
    assert [entry["id"] for entry in signed_in.get("/api/documents").json()] == [document_id]
    assert signed_in.delete(f"/api/documents/{document_id}").status_code == 204
