"""The Mutual NDA: its fields, its part of the LLM's instructions, and applying the LLM's updates.

The NDA has its own Cover Page template with typed choices (term lengths and options), so unlike
the other documents (documents/terms.py) its fields are a fixed model. Field names are camelCase
to match the frontend's NdaFormData (frontend/lib/nda/types.ts).
"""

from typing import Literal

from pydantic import BaseModel

from app.documents.common import (
    PartyFields,
    PartyUpdate,
    Text,
    apply_party,
    clean_effective_date,
    clean_text,
)

MAX_YEARS = 99
"""The longest term the frontend can show (MAX_YEARS in frontend/lib/nda/fill.ts)."""


# ---- The document's fields, as the frontend holds them ----


class NdaFields(BaseModel):
    purpose: Text
    effectiveDate: Text
    """YYYY-MM-DD, or "" until chosen (the frontend then shows today)."""
    mndaTerm: Literal["expires", "untilTerminated"]
    mndaTermYears: int
    confidentialityTerm: Literal["years", "perpetual"]
    confidentialityYears: int
    governingLaw: Text
    jurisdiction: Text
    modifications: Text
    parties: tuple[PartyFields, PartyFields]


# ---- What the LLM returns for the NDA each turn ----
# Every field is required but nullable (null = unchanged): strict Structured Outputs need every
# property listed as required. Range and format checks happen in apply_update, not the schema.


class NdaUpdate(BaseModel):
    purpose: str | None
    effectiveDate: str | None
    mndaTerm: Literal["expires", "untilTerminated"] | None
    mndaTermYears: int | None
    confidentialityTerm: Literal["years", "perpetual"] | None
    confidentialityYears: int | None
    governingLaw: str | None
    jurisdiction: str | None
    modifications: str | None
    party1: PartyUpdate | None
    party2: PartyUpdate | None


# ---- The NDA's part of the LLM's instructions (see documents/prompt.py) ----

NDA_INSTRUCTIONS = """\
The fields of the Mutual NDA (record changes in `nda`):
- purpose: how Confidential Information may be used.
- effectiveDate: the date the NDA starts, as YYYY-MM-DD. Blank means today ({today}), which is \
usually right: mention it in your final summary rather than asking about it.
- mndaTerm: "expires" (the NDA lasts mndaTermYears years from the effective date, 1 to \
{max_years}) or "untilTerminated" (it continues until a party terminates it).
- confidentialityTerm: "years" (information stays confidential for confidentialityYears years \
from the effective date, 1 to {max_years}; trade secrets stay protected for as long as they \
remain trade secrets) or "perpetual" (in perpetuity).
- governingLaw: the state whose laws govern the agreement, for example "Delaware".
- jurisdiction: the courts that hear disputes, for example "courts located in New Castle, DE".
- modifications: optional changes to the standard terms, as plain text. Usually there are none.
- party1 and party2: each party's company name, the name and title of the person signing for \
it, and noticeAddress (an email or postal address for legal notices).

The purpose and both terms (1 year each) start as defaults from the template, not as the user's \
choices: ask the user to confirm or change them. When setting mndaTermYears or \
confidentialityYears, also set mndaTerm to "expires" or confidentialityTerm to "years".

The NDA is complete once the user has given or confirmed: both parties' company, signer name, \
signer title and notice address; the purpose; the MNDA term; the term of confidentiality; the \
governing law; the jurisdiction; and whether there are any modifications ("none" is an answer).

Work through what is still missing in this order: the parties' companies, the purpose, the \
signers and notice addresses, the two terms, governing law and jurisdiction, then modifications.
"""


# ---- Applying the LLM's updates ----


def _years(value: int) -> int | None:
    """The number of years, or None if it is outside what the NDA allows."""
    if isinstance(value, bool) or not 1 <= value <= MAX_YEARS:
        return None
    return value


def apply_update(fields: NdaFields, update: NdaUpdate) -> NdaFields:
    """Returns `fields` with the LLM's updates applied, ignoring any value the NDA cannot use."""
    changes: dict[str, object] = {}

    for key in ("purpose", "governingLaw", "jurisdiction", "modifications"):
        value = getattr(update, key)
        if value is not None:
            changes[key] = clean_text(value)

    if update.effectiveDate is not None:
        effective_date = clean_effective_date(update.effectiveDate)
        if effective_date is not None:
            changes["effectiveDate"] = effective_date

    if update.mndaTerm is not None:
        changes["mndaTerm"] = update.mndaTerm
    if update.mndaTermYears is not None and (years := _years(update.mndaTermYears)):
        changes["mndaTermYears"] = years
        changes.setdefault("mndaTerm", "expires")

    if update.confidentialityTerm is not None:
        changes["confidentialityTerm"] = update.confidentialityTerm
    if update.confidentialityYears is not None and (years := _years(update.confidentialityYears)):
        changes["confidentialityYears"] = years
        changes.setdefault("confidentialityTerm", "years")

    changes["parties"] = (
        apply_party(fields.parties[0], update.party1),
        apply_party(fields.parties[1], update.party2),
    )
    return fields.model_copy(update=changes)
