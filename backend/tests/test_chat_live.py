"""Calls the real LLM. Skipped by default; run with: uv run pytest -m live"""

import os

import pytest

from app.config import get_settings
from tests.helpers import blank_nda_fields

# Load the project's .env (for OPENROUTER_API_KEY) before deciding whether to skip.
get_settings()

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY is not set"),
]


def test_the_assistant_fills_in_fields_from_the_conversation(client):
    message = (
        "The NDA is between Acme Corp and Beta LLC. Jane Smith, CEO, signs for Acme. "
        "It should last 2 years, and Delaware law applies."
    )

    response = client.post(
        "/api/chat",
        json={
            "messages": [{"role": "user", "content": message}],
            "fields": blank_nda_fields(),
            "today": "2026-12-04",
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    fields = body["fields"]
    assert body["reply"].strip()
    assert "Delaware" in fields["governingLaw"]
    assert fields["mndaTermYears"] == 2
    assert fields["parties"][0]["company"] == "Acme Corp"
    assert fields["parties"][0]["name"] == "Jane Smith"
    assert fields["parties"][1]["company"] == "Beta LLC"


def chat(client, messages: list[dict], fields: dict) -> dict:
    response = client.post(
        "/api/chat", json={"messages": messages, "fields": fields, "today": "2026-12-04"}
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_the_assistant_applies_a_correction(client):
    fields = blank_nda_fields() | {
        "governingLaw": "Delaware",
        "jurisdiction": "courts located in New Castle, DE",
    }
    messages = [
        {"role": "user", "content": "Delaware law, courts in New Castle, DE."},
        {"role": "assistant", "content": "Got it: Delaware law, courts in New Castle, DE."},
        {"role": "user", "content": "Actually, make it California law, courts in San Francisco, CA."},
    ]

    result = chat(client, messages, fields)["fields"]

    assert "California" in result["governingLaw"]
    assert "San Francisco" in result["jurisdiction"]


def test_the_assistant_answers_legal_questions_without_changing_fields(client):
    messages = [{"role": "user", "content": "What does a perpetual confidentiality term mean?"}]

    body = chat(client, messages, blank_nda_fields())

    assert body["reply"].strip()
    assert body["fields"] == blank_nda_fields()
