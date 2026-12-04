"""The documents Prelegal can draft, read from documents.json and catalog.json in the project root.

documents.json is the one list of each document's party roles and Key Terms; the frontend reads
the same file at build time (frontend/lib/document/load.ts). catalog.json supplies each
document's name and description, matched by template file.
"""

import json
from functools import cache
from pathlib import Path
from typing import Self

from pydantic import BaseModel, Field, model_validator

PROJECT_DIR = Path(__file__).resolve().parents[3]
"""The project root locally, and /app in Docker, where documents.json and catalog.json are."""

NDA_ID = "mutual-nda"

SHARED_TERM_IDS = ("effectiveDate", "governingLaw", "chosenCourts")
"""Key Terms that carry over when the user switches documents (with the parties)."""


class KeyTerm(BaseModel):
    id: str = Field(pattern=r"^[a-z][A-Za-z]*$")
    label: str
    description: str
    optional: bool = False


class DocumentSpec(BaseModel):
    id: str = Field(pattern=r"^[a-z][a-z-]*$")
    template: str
    name: str = ""
    """From catalog.json."""
    description: str = ""
    """From catalog.json."""
    parties: tuple[str, str] | None = None
    """The two party roles, e.g. ("Customer", "Provider"). None for the Mutual NDA."""
    keyTerms: list[KeyTerm] = []

    @model_validator(mode="after")
    def has_unique_terms(self) -> Self:
        ids = [term.id for term in self.keyTerms]
        if len(ids) != len(set(ids)):
            raise ValueError(f"{self.id} lists a Key Term twice.")
        if self.id != NDA_ID and (self.parties is None or not self.keyTerms):
            raise ValueError(f"{self.id} needs its parties and Key Terms.")
        return self

    def term(self, term_id: str) -> KeyTerm | None:
        return next((term for term in self.keyTerms if term.id == term_id), None)


@cache
def documents() -> dict[str, DocumentSpec]:
    """Every document, by id, in the order of documents.json."""
    specs = json.loads((PROJECT_DIR / "documents.json").read_text(encoding="utf-8"))["documents"]
    catalog = json.loads((PROJECT_DIR / "catalog.json").read_text(encoding="utf-8"))["templates"]
    by_template = {entry["filename"]: entry for entry in catalog}

    result: dict[str, DocumentSpec] = {}
    for raw in specs:
        entry = by_template.get(raw["template"])
        if entry is None:
            raise ValueError(f"{raw['template']} is not in catalog.json.")
        spec = DocumentSpec.model_validate(
            raw | {"name": entry["name"], "description": entry["description"]}
        )
        if spec.id in result:
            raise ValueError(f"documents.json lists {spec.id} twice.")
        result[spec.id] = spec
    if NDA_ID not in result:
        raise ValueError(f"documents.json has no {NDA_ID}.")
    return result


def all_term_ids() -> list[str]:
    """Every Key Term id used by any document, each once."""
    return list(dict.fromkeys(term.id for spec in documents().values() for term in spec.keyTerms))
