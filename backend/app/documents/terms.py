"""The documents other than the Mutual NDA: their parties and plain-text Key Terms (documents.json)."""

from typing import Literal

from pydantic import BaseModel, Field

from app.documents.common import (
    PartyFields,
    PartyUpdate,
    Text,
    apply_party,
    clean_effective_date,
    clean_text,
)
from app.documents.registry import DocumentSpec, all_term_ids

TermId = Literal[tuple(all_term_ids())]  # type: ignore[valid-type]
"""Any document's Key Term id. A fixed list, so the LLM cannot make one up."""


class TermsFields(BaseModel):
    """The chosen document's Key Terms, by id, and its two parties (in its party-role order)."""

    values: dict[TermId, Text] = {}  # type: ignore[valid-type]
    parties: tuple[PartyFields, PartyFields] = (PartyFields(), PartyFields())


# ---- What the LLM returns for these documents each turn (strict: all required, null = unchanged) ----


class TermValue(BaseModel):
    id: TermId  # type: ignore[valid-type]
    value: str


class TermsUpdate(BaseModel):
    values: list[TermValue] = Field(
        description="Key Terms the user just gave or changed; leave out everything else."
    )
    """A list, not an object, because strict Structured Outputs cannot have free-form keys."""
    party1: PartyUpdate | None
    party2: PartyUpdate | None


def apply_terms_update(spec: DocumentSpec, fields: TermsFields, update: TermsUpdate) -> TermsFields:
    """Returns `fields` with the LLM's updates applied, ignoring terms `spec` does not have."""
    values = dict(fields.values)
    for change in update.values:
        if spec.term(change.id) is None:
            continue
        if change.id == "effectiveDate":
            effective_date = clean_effective_date(change.value)
            if effective_date is not None:
                values[change.id] = effective_date
        else:
            values[change.id] = clean_text(change.value)

    return TermsFields(
        values=values,
        parties=(
            apply_party(fields.parties[0], update.party1),
            apply_party(fields.parties[1], update.party2),
        ),
    )
