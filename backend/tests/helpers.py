"""Shared test data."""


def blank_nda_fields() -> dict:
    """The Mutual NDA's fields as the frontend first sends them, before the user has said anything."""
    party = {"name": "", "title": "", "company": "", "noticeAddress": ""}
    return {
        "purpose": "Evaluating a business relationship.",
        "effectiveDate": "",
        "mndaTerm": "expires",
        "mndaTermYears": 1,
        "confidentialityTerm": "years",
        "confidentialityYears": 1,
        "governingLaw": "",
        "jurisdiction": "",
        "modifications": "",
        "parties": [dict(party), dict(party)],
    }
