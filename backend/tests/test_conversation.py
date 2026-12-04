from app.documents.common import PartyFields, PartyUpdate
from app.documents.conversation import ChatReply, ChatState, apply_reply, carry_over
from app.documents.nda import NdaUpdate
from app.documents.terms import TermsFields
from tests.helpers import chat_reply as reply
from tests.helpers import initial_state, terms_update, unchanged

ACME = PartyFields(name="Jane Smith", title="CEO", company="Acme Inc", noticeAddress="legal@acme.com")
BETA = PartyFields(company="Beta LLC")


def nda_state(**nda_changes) -> ChatState:
    state = ChatState.model_validate(initial_state(documentId="mutual-nda"))
    return state.model_copy(update={"nda": state.nda.model_copy(update=nda_changes)})


def csa_state(values: dict[str, str]) -> ChatState:
    state = ChatState.model_validate(initial_state(documentId="csa"))
    return state.model_copy(update={"terms": TermsFields(values=values, parties=(ACME, BETA))})


def test_choosing_a_document_and_recording_its_parties_in_one_reply():
    state = ChatState.model_validate(initial_state())

    result = apply_reply(
        state,
        reply(
            document="csa",
            terms=terms_update(party1=unchanged(PartyUpdate, company="Acme Inc")),
        ),
    )

    assert result.documentId == "csa"
    assert result.terms.parties[0].company == "Acme Inc"


def test_no_document_and_no_updates_changes_nothing():
    state = ChatState.model_validate(initial_state())
    assert apply_reply(state, reply()) == state


def test_updates_for_a_document_that_is_not_chosen_are_ignored():
    state = ChatState.model_validate(initial_state())
    assert apply_reply(state, reply(terms=terms_update({"governingLaw": "Delaware"}))) == state

    csa = csa_state({})
    result = apply_reply(csa, reply(nda=unchanged(NdaUpdate, governingLaw="Delaware")))
    assert result == csa


def test_switching_from_the_nda_carries_over_shared_details_only():
    state = nda_state(
        parties=(ACME, BETA),
        effectiveDate="2027-01-15",
        governingLaw="Delaware",
        jurisdiction="courts located in New Castle, DE",
        purpose="Exploring a deal.",
    )

    result = carry_over(state, "csa")

    assert result.documentId == "csa"
    assert result.terms.parties == (ACME, BETA)
    assert result.terms.values == {
        "effectiveDate": "2027-01-15",
        "governingLaw": "Delaware",
        "chosenCourts": "courts located in New Castle, DE",
    }


def test_switching_between_other_documents_drops_their_own_terms():
    state = csa_state({"governingLaw": "Delaware", "generalCapAmount": "$1M"})

    result = carry_over(state, "psa")

    assert result.terms.values == {"governingLaw": "Delaware"}
    assert result.terms.parties == (ACME, BETA)


def test_shared_details_survive_a_document_that_does_not_use_them():
    # The DPA has no governing law, but switching on to the CSA brings it back.
    state = carry_over(carry_over(csa_state({"governingLaw": "Delaware"}), "dpa"), "pilot")
    assert state.terms.values == {"governingLaw": "Delaware"}


def test_switching_to_the_nda_carries_over_shared_details():
    state = csa_state(
        {"effectiveDate": "2027-01-15", "governingLaw": "Delaware", "chosenCourts": "New Castle, DE"}
    )

    result = carry_over(state, "mutual-nda")

    assert result.documentId == "mutual-nda"
    assert result.nda.parties == (ACME, BETA)
    assert result.nda.effectiveDate == "2027-01-15"
    assert result.nda.governingLaw == "Delaware"
    assert result.nda.jurisdiction == "New Castle, DE"
    assert result.nda.purpose == "Evaluating a business relationship."


def test_choosing_the_same_document_again_changes_nothing():
    state = csa_state({"generalCapAmount": "$1M"})
    assert carry_over(state, "csa") == state


def test_updates_in_a_switching_reply_apply_to_the_new_document():
    state = nda_state(parties=(ACME, BETA))

    result = apply_reply(state, reply(document="pilot", terms=terms_update({"pilotPeriod": "90 days"})))

    assert result.documentId == "pilot"
    assert result.terms.values == {"pilotPeriod": "90 days"}


def test_every_reply_field_is_required_for_structured_outputs():
    # Strict Structured Outputs reject schemas with optional properties, at every level.
    schema = ChatReply.model_json_schema()
    for model in [schema, *schema["$defs"].values()]:
        if "properties" in model:
            assert set(model["required"]) == set(model["properties"]), model.get("title")
