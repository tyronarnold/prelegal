"""The chat's state (which document, and its fields) and applying one LLM reply to it."""

from typing import Literal

from pydantic import BaseModel, Field

from app.documents.common import clean_effective_date
from app.documents.nda import NdaFields, NdaUpdate, apply_update
from app.documents.registry import NDA_ID, SHARED_TERM_IDS, documents
from app.documents.terms import TermsFields, TermsUpdate, apply_terms_update

DocumentId = Literal[tuple(documents())]  # type: ignore[valid-type]


class ChatState(BaseModel):
    """Everything the browser holds: the chosen document (None until chosen) and its fields.

    The NDA's fields are always present (the frontend fills its defaults from the template);
    `terms` holds whichever other document is chosen.
    """

    documentId: DocumentId | None  # type: ignore[valid-type]
    nda: NdaFields
    terms: TermsFields


class ChatReply(BaseModel):
    """What the LLM returns each turn. Every field is required but nullable (strict mode)."""

    reply: str = Field(description="Your next message to the user, in plain text.")
    document: DocumentId | None = Field(  # type: ignore[valid-type]
        description="The id of the document to choose or switch to; null when it is not changing."
    )
    nda: NdaUpdate | None = Field(
        description="Changes to the Mutual NDA's fields, when it is the chosen document."
    )
    terms: TermsUpdate | None = Field(
        description="Changes to the chosen document's parties and Key Terms (any other document)."
    )


def carry_over(state: ChatState, target_id: str) -> ChatState:
    """Switches to `target_id`, keeping the parties, effective date, governing law and courts.

    Parties carry over by position (party 1 stays party 1); the assistant checks the roles.
    """
    if target_id == state.documentId:
        return state

    if state.documentId == NDA_ID:
        parties = state.nda.parties
        shared = {
            "effectiveDate": state.nda.effectiveDate,
            "governingLaw": state.nda.governingLaw,
            "chosenCourts": state.nda.jurisdiction,
        }
    else:
        parties = state.terms.parties
        shared = {key: state.terms.values.get(key, "") for key in SHARED_TERM_IDS}

    if target_id == NDA_ID:
        effective_date = clean_effective_date(shared["effectiveDate"]) or ""
        new_nda = state.nda.model_copy(
            update={
                "parties": parties,
                "effectiveDate": effective_date or state.nda.effectiveDate,
                "governingLaw": shared["governingLaw"] or state.nda.governingLaw,
                "jurisdiction": shared["chosenCourts"] or state.nda.jurisdiction,
            }
        )
        return state.model_copy(update={"documentId": target_id, "nda": new_nda})

    # Shared values are kept even if the target lacks them, so they survive a later switch.
    values = {key: value for key, value in shared.items() if value}
    new_terms = TermsFields(values=values, parties=parties)
    return state.model_copy(update={"documentId": target_id, "terms": new_terms})


def apply_reply(state: ChatState, reply: ChatReply) -> ChatState:
    """Applies the LLM's choice of document, then its changes to that document's fields.

    An update for a document other than the (newly) chosen one is ignored.
    """
    if reply.document is not None:
        state = carry_over(state, reply.document)

    if state.documentId == NDA_ID and reply.nda is not None:
        state = state.model_copy(update={"nda": apply_update(state.nda, reply.nda)})
    elif state.documentId not in (None, NDA_ID) and reply.terms is not None:
        spec = documents()[state.documentId]
        state = state.model_copy(
            update={"terms": apply_terms_update(spec, state.terms, reply.terms)}
        )
    return state
