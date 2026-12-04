from datetime import date

from app.documents.conversation import ChatState
from app.documents.prompt import build_messages
from app.documents.registry import documents
from tests.helpers import initial_state

TODAY = date(2026, 12, 4)
HISTORY = [
    {"role": "user", "content": "Hi"},
    {"role": "assistant", "content": "Which document do you need?"},
    {"role": "user", "content": "A pilot agreement"},
]


def system_prompt(**state) -> str:
    messages = build_messages(HISTORY, ChatState.model_validate(initial_state(**state)), TODAY)
    assert messages[0]["role"] == "system"
    assert messages[1:] == HISTORY
    return messages[0]["content"]


def test_lists_every_document_with_its_parties():
    prompt = system_prompt()

    for spec in documents().values():
        assert f"- {spec.id}: {spec.name}" in prompt
    assert "(parties: Customer and Provider)" in prompt
    assert "(parties: Company and Partner)" in prompt
    assert "No document is chosen yet" in prompt


def test_explains_how_to_handle_unsupported_documents():
    prompt = system_prompt()
    assert "not in the list" in prompt
    assert "closest document" in prompt


def test_the_nda_section_has_its_fields_today_and_state():
    state = initial_state(documentId="mutual-nda")
    state["nda"]["governingLaw"] = "Delaware"

    prompt = system_prompt(**state)

    assert "The chosen document is the Mutual Non-Disclosure Agreement" in prompt
    assert "1 to 99" in prompt
    assert "2026-12-04" in prompt
    assert '"governingLaw": "Delaware"' in prompt
    assert "Key Terms (use these ids" not in prompt


def test_another_document_lists_its_parties_and_key_terms():
    state = initial_state(documentId="pilot")
    state["terms"]["values"] = {"pilotPeriod": "90 days", "dpa": "left over"}

    prompt = system_prompt(**state)

    assert "The chosen document is the Pilot Agreement (pilot)" in prompt
    assert "party1 is the Customer and party2 is the Provider" in prompt
    assert "- pilotPeriod (Pilot Period): " in prompt
    assert '"pilotPeriod": "90 days"' in prompt
    assert "left over" not in prompt  # only the chosen document's own terms are shown
    assert "effectiveDate, which is YYYY-MM-DD" in prompt


def test_optional_terms_are_marked_and_documents_without_a_date_skip_the_date_rule():
    prompt = system_prompt(**initial_state(documentId="ai-addendum"))

    assert "- trainingData (Training Data, optional): " in prompt
    assert "effectiveDate, which is YYYY-MM-DD" not in prompt


def test_asks_for_a_blank_line_before_the_next_question():
    assert "leave a blank line (two newlines) and ask for the next missing detail" in system_prompt()
