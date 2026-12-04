import pytest
from pydantic import ValidationError

from app.documents.common import MAX_TEXT_LENGTH, PartyFields, PartyUpdate
from app.documents.registry import documents
from app.documents.terms import TermsFields, TermValue, apply_terms_update
from tests.helpers import terms_update, unchanged

CSA = documents()["csa"]


def test_key_terms_are_set_trimmed_and_capped():
    result = apply_terms_update(
        CSA,
        TermsFields(),
        terms_update({"governingLaw": " Delaware ", "technicalSupport": "x" * (MAX_TEXT_LENGTH + 5)}),
    )
    assert result.values == {"governingLaw": "Delaware", "technicalSupport": "x" * MAX_TEXT_LENGTH}


def test_terms_the_document_does_not_have_are_ignored():
    # pilotPeriod belongs to the Pilot Agreement, not the Cloud Service Agreement.
    result = apply_terms_update(CSA, TermsFields(), terms_update({"pilotPeriod": "90 days"}))
    assert result.values == {}


def test_unknown_term_ids_are_rejected_by_the_schema():
    with pytest.raises(ValidationError):
        TermValue(id="madeUpTerm", value="x")


def test_only_real_iso_dates_are_accepted_as_the_effective_date():
    good = apply_terms_update(CSA, TermsFields(), terms_update({"effectiveDate": "2027-01-15"}))
    assert good.values["effectiveDate"] == "2027-01-15"

    bad = apply_terms_update(CSA, TermsFields(), terms_update({"effectiveDate": "next week"}))
    assert "effectiveDate" not in bad.values
    kept = apply_terms_update(CSA, good, terms_update({"effectiveDate": "2027-02-31"}))
    assert kept.values["effectiveDate"] == "2027-01-15"


def test_existing_values_are_kept_and_can_be_changed():
    fields = TermsFields(values={"governingLaw": "Delaware", "chosenCourts": "New Castle, DE"})

    result = apply_terms_update(CSA, fields, terms_update({"governingLaw": "California"}))

    assert result.values == {"governingLaw": "California", "chosenCourts": "New Castle, DE"}


def test_party_updates_change_only_the_named_party_and_details():
    result = apply_terms_update(
        CSA,
        TermsFields(),
        terms_update(party2=unchanged(PartyUpdate, company=" CloudCo LLC ")),
    )
    assert result.parties == (PartyFields(), PartyFields(company="CloudCo LLC"))
