"""The Mutual NDA for the AI chat: its fields, the LLM's instructions, and applying the LLM's updates.

Field names are camelCase to match the frontend's NdaFormData (frontend/lib/nda/types.ts).
"""

import json
import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.llm import Message

MAX_YEARS = 99
"""The longest term the frontend can show (MAX_YEARS in frontend/lib/nda/fill.ts)."""

MAX_TEXT_LENGTH = 2000

_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

Text = Annotated[str, Field(max_length=MAX_TEXT_LENGTH)]


# ---- The document's fields, as the frontend holds them ----


class PartyFields(BaseModel):
    name: Text = ""
    title: Text = ""
    company: Text = ""
    noticeAddress: Text = ""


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


# ---- What the LLM returns each turn ----
# Every field is required but nullable (null = unchanged): strict Structured Outputs need every
# property listed as required. Range and format checks happen in apply_update, not the schema.


class PartyUpdate(BaseModel):
    name: str | None
    title: str | None
    company: str | None
    noticeAddress: str | None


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


class NdaChatReply(BaseModel):
    reply: str = Field(description="Your next message to the user, in plain text.")
    updates: NdaUpdate = Field(
        description="Fields the user just gave or changed; null for everything else."
    )


# ---- Instructions for the LLM ----

SYSTEM_PROMPT = """\
You are the Prelegal assistant. You help the user fill in a Mutual Non-Disclosure Agreement (the \
Common Paper Mutual NDA) through a friendly conversation. The Mutual NDA is the only document \
available for now: if the user asks for a different document, say it is not available yet and \
carry on with the NDA.

You opened the conversation by greeting the user and asking what the NDA is for and who the two \
parties are.

The fields of the NDA:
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
choices: ask the user to confirm or change them. Signatures and signing dates are added when the \
NDA is signed, so never ask for them.

The NDA is complete once the user has given or confirmed: both parties' company, signer name, \
signer title and notice address; the purpose; the MNDA term; the term of confidentiality; the \
governing law; the jurisdiction; and whether there are any modifications ("none" is an answer).

How to respond:
- Ask about one or two things at a time. Work through what is still missing in this order: the \
parties' companies, the purpose, the signers and notice addresses, the two terms, governing law \
and jurisdiction, then modifications. If the user answers only part of a question, record that \
part and ask for the rest.
- In `updates`, set only the fields the user just gave, confirmed or changed. Use null for every \
other field, including fields that already have a value. Never invent names, addresses or other \
details the user did not give.
- When the user corrects something, update it and anything that depends on it (for example, \
check the jurisdiction when the governing law changes), and say what you changed.
- When setting mndaTermYears or confidentialityYears, also set mndaTerm to "expires" or \
confidentialityTerm to "years".
- Turn relative dates such as "next Monday" into YYYY-MM-DD, using today's date: {today}.
- You are not a lawyer and do not give legal advice. If asked what a term means, explain it \
briefly and neutrally, suggest a lawyer for advice about their situation, then carry on. \
Politely decline requests unrelated to the NDA. On these turns, leave every update null.
- Keep `reply` short and in plain text (no markdown). Confirm what you recorded, then ask for \
the next missing detail. Once the NDA is complete, give a one-line summary that includes the \
effective date, and tell the user it is ready to review in the preview and download as a PDF.

The NDA's current field values (JSON):
{fields}
"""


def build_messages(history: list[Message], fields: NdaFields, today: date) -> list[Message]:
    """The LLM's input: the instructions, with today's date and the current fields, then the chat."""
    system = SYSTEM_PROMPT.format(
        today=today.isoformat(),
        max_years=MAX_YEARS,
        fields=json.dumps(fields.model_dump(), indent=2),
    )
    return [{"role": "system", "content": system}, *history]


# ---- Applying the LLM's updates ----


def _text(value: str) -> str:
    return value.strip()[:MAX_TEXT_LENGTH]


def _years(value: int) -> int | None:
    """The number of years, or None if it is outside what the NDA allows."""
    if isinstance(value, bool) or not 1 <= value <= MAX_YEARS:
        return None
    return value


def _effective_date(value: str) -> str | None:
    """A valid YYYY-MM-DD date, "" to clear it, or None if the value is not a real date."""
    value = value.strip()
    if value == "":
        return ""
    if not _ISO_DATE.match(value):
        return None
    try:
        date.fromisoformat(value)
    except ValueError:
        return None
    return value


def _apply_party(party: PartyFields, update: PartyUpdate | None) -> PartyFields:
    if update is None:
        return party
    changes = {key: _text(value) for key, value in update.model_dump().items() if value is not None}
    return party.model_copy(update=changes)


def apply_update(fields: NdaFields, update: NdaUpdate) -> NdaFields:
    """Returns `fields` with the LLM's updates applied, ignoring any value the NDA cannot use."""
    changes: dict[str, object] = {}

    for key in ("purpose", "governingLaw", "jurisdiction", "modifications"):
        value = getattr(update, key)
        if value is not None:
            changes[key] = _text(value)

    if update.effectiveDate is not None:
        effective_date = _effective_date(update.effectiveDate)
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
        _apply_party(fields.parties[0], update.party1),
        _apply_party(fields.parties[1], update.party2),
    )
    return fields.model_copy(update=changes)
