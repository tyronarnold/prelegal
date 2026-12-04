"""Calls the real LLM. Skipped by default; run with: uv run pytest -m live"""

import os

import pytest

from app.config import get_settings
from tests.helpers import blank_nda_fields, initial_state

# Load the project's .env (for OPENROUTER_API_KEY) before deciding whether to skip.
get_settings()

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY is not set"),
]


def chat(client, messages: list[dict], state: dict) -> dict:
    response = client.post(
        "/api/chat", json={"messages": messages, "state": state, "today": "2026-12-04"}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["reply"].strip()
    return body


def say(text: str) -> list[dict]:
    return [{"role": "user", "content": text}]


def test_the_assistant_chooses_a_document_and_records_its_parties(client):
    body = chat(
        client,
        say("I need a cloud services agreement. Acme Inc is the customer and CloudCo LLC is the provider."),
        initial_state(),
    )

    state = body["state"]
    assert state["documentId"] == "csa"
    assert [party["company"] for party in state["terms"]["parties"]] == ["Acme Inc", "CloudCo LLC"]


def test_the_assistant_offers_the_closest_document_for_an_unsupported_one(client):
    body = chat(client, say("Can you draft an employment contract for a new hire?"), initial_state())

    assert body["state"] == initial_state()  # nothing is chosen until the user agrees
    reply = body["reply"].lower()
    assert "employment" in reply
    assert any(name in reply for name in ("professional services", "consulting", "psa"))


def test_the_assistant_fills_key_terms_of_the_chosen_document(client):
    state = initial_state(documentId="pilot")
    state["terms"]["parties"][0]["company"] = "Acme Inc"
    state["terms"]["parties"][1]["company"] = "Beta LLC"
    message = "The pilot runs for 90 days, liability is capped at $50,000, and Delaware law applies."

    body = chat(client, say(message), state)
    values = body["state"]["terms"]["values"]

    assert "\n\n" in body["reply"].strip()  # a blank line before the next question
    assert "90" in values["pilotPeriod"]
    assert "50,000" in values["generalCapAmount"]
    assert "Delaware" in values["governingLaw"]


def test_the_assistant_fills_in_nda_fields_from_the_conversation(client):
    message = (
        "The NDA is between Acme Corp and Beta LLC. Jane Smith, CEO, signs for Acme. "
        "It should last 2 years, and Delaware law applies."
    )

    nda = chat(client, say(message), initial_state(documentId="mutual-nda"))["state"]["nda"]

    assert "Delaware" in nda["governingLaw"]
    assert nda["mndaTermYears"] == 2
    assert nda["parties"][0]["company"] == "Acme Corp"
    assert nda["parties"][0]["name"] == "Jane Smith"
    assert nda["parties"][1]["company"] == "Beta LLC"


def test_the_assistant_switches_documents_and_carries_over_shared_details(client):
    state = initial_state(documentId="mutual-nda")
    state["nda"]["governingLaw"] = "Delaware"
    state["nda"]["parties"][0]["company"] = "Acme Inc"
    state["nda"]["parties"][1]["company"] = "Beta LLC"
    messages = [
        {"role": "user", "content": "An NDA between Acme Inc and Beta LLC, under Delaware law."},
        {"role": "assistant", "content": "Got it. What is the NDA for?"},
        {"role": "user", "content": "Actually, Beta will pilot our product first. Let's do a pilot agreement instead."},
    ]

    new_state = chat(client, messages, state)["state"]

    assert new_state["documentId"] == "pilot"
    assert new_state["terms"]["values"]["governingLaw"] == "Delaware"
    assert {party["company"] for party in new_state["terms"]["parties"]} == {"Acme Inc", "Beta LLC"}


def test_the_assistant_answers_legal_questions_without_changing_fields(client):
    state = initial_state(documentId="mutual-nda")

    body = chat(client, say("What does a perpetual confidentiality term mean?"), state)

    assert body["state"] == state
    assert body["state"]["nda"] == blank_nda_fields()
