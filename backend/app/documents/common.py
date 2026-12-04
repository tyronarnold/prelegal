"""Field types and value checks shared by every document."""

import re
from datetime import date
from typing import Annotated

from pydantic import BaseModel, Field

MAX_TEXT_LENGTH = 2000

Text = Annotated[str, Field(max_length=MAX_TEXT_LENGTH)]

_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class PartyFields(BaseModel):
    """One party: the company, and the person who signs for it."""

    name: Text = ""
    title: Text = ""
    company: Text = ""
    noticeAddress: Text = ""


class PartyUpdate(BaseModel):
    """The LLM's changes to one party; null leaves a detail unchanged."""

    name: str | None
    title: str | None
    company: str | None
    noticeAddress: str | None


def clean_text(value: str) -> str:
    return value.strip()[:MAX_TEXT_LENGTH]


def clean_effective_date(value: str) -> str | None:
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


def apply_party(party: PartyFields, update: PartyUpdate | None) -> PartyFields:
    if update is None:
        return party
    changes = {
        key: clean_text(value) for key, value in update.model_dump().items() if value is not None
    }
    return party.model_copy(update=changes)
