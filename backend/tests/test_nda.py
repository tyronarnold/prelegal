from datetime import date

from app.documents.nda import (
    MAX_TEXT_LENGTH,
    NdaFields,
    NdaUpdate,
    PartyFields,
    PartyUpdate,
    apply_update,
    build_messages,
)
from tests.helpers import blank_nda_fields


def blank_fields() -> NdaFields:
    return NdaFields.model_validate(blank_nda_fields())


def update(**changes) -> NdaUpdate:
    """An update that leaves everything unchanged apart from `changes`."""
    return NdaUpdate(**{name: None for name in NdaUpdate.model_fields} | changes)


def party_update(**changes) -> PartyUpdate:
    return PartyUpdate(**{name: None for name in PartyUpdate.model_fields} | changes)


def test_an_empty_update_changes_nothing():
    assert apply_update(blank_fields(), update()) == blank_fields()


def test_text_fields_are_set_trimmed_and_capped():
    result = apply_update(
        blank_fields(),
        update(governingLaw="  Delaware ", modifications="x" * (MAX_TEXT_LENGTH + 50)),
    )
    assert result.governingLaw == "Delaware"
    assert result.modifications == "x" * MAX_TEXT_LENGTH
    assert result.jurisdiction == ""


def test_an_empty_string_clears_a_field():
    fields = apply_update(blank_fields(), update(governingLaw="Delaware"))
    assert apply_update(fields, update(governingLaw="")).governingLaw == ""


def test_party_updates_change_only_the_named_party_and_details():
    fields = blank_fields()
    fields.parties[1].title = "CEO"

    result = apply_update(
        fields, update(party2=party_update(company=" Beta LLC ", noticeAddress="legal@beta.com"))
    )

    assert result.parties[0] == PartyFields()
    assert result.parties[1] == PartyFields(
        company="Beta LLC", title="CEO", noticeAddress="legal@beta.com"
    )


def test_years_within_range_are_applied_and_select_the_years_option():
    fields = blank_fields().model_copy(
        update={"mndaTerm": "untilTerminated", "confidentialityTerm": "perpetual"}
    )

    result = apply_update(fields, update(mndaTermYears=3, confidentialityYears=99))

    assert (result.mndaTerm, result.mndaTermYears) == ("expires", 3)
    assert (result.confidentialityTerm, result.confidentialityYears) == ("years", 99)


def test_years_outside_the_allowed_range_are_ignored():
    for years in (0, -2, 100):
        result = apply_update(blank_fields(), update(mndaTermYears=years, confidentialityYears=years))
        assert result.mndaTermYears == 1
        assert result.confidentialityYears == 1


def test_term_modes_can_change_without_years():
    result = apply_update(
        blank_fields(), update(mndaTerm="untilTerminated", confidentialityTerm="perpetual")
    )
    assert result.mndaTerm == "untilTerminated"
    assert result.confidentialityTerm == "perpetual"
    assert result.mndaTermYears == 1


def test_an_explicit_mode_wins_over_the_mode_implied_by_years():
    result = apply_update(blank_fields(), update(mndaTerm="untilTerminated", mndaTermYears=2))
    assert result.mndaTerm == "untilTerminated"
    assert result.mndaTermYears == 2


def test_only_real_iso_dates_are_accepted_as_the_effective_date():
    assert apply_update(blank_fields(), update(effectiveDate="2027-01-15")).effectiveDate == "2027-01-15"
    for bad in ("2027-02-31", "tomorrow", "01/15/2027", "2027-1-5"):
        assert apply_update(blank_fields(), update(effectiveDate=bad)).effectiveDate == ""

    dated = blank_fields().model_copy(update={"effectiveDate": "2027-01-15"})
    assert apply_update(dated, update(effectiveDate="")).effectiveDate == ""


def test_build_messages_puts_instructions_today_and_fields_before_the_chat():
    history = [
        {"role": "user", "content": "Hi"},
        {"role": "assistant", "content": "Who are the parties?"},
        {"role": "user", "content": "Acme and Beta"},
    ]
    fields = blank_fields().model_copy(update={"governingLaw": "Delaware"})

    messages = build_messages(history, fields, date(2026, 12, 4))

    assert messages[0]["role"] == "system"
    assert "2026-12-04" in messages[0]["content"]
    assert '"governingLaw": "Delaware"' in messages[0]["content"]
    assert "1 to 99" in messages[0]["content"]
    assert messages[1:] == history


def test_every_update_field_is_required_for_structured_outputs():
    # Strict Structured Outputs reject schemas with optional properties.
    for model in (NdaUpdate, PartyUpdate):
        schema = model.model_json_schema()
        assert set(schema["required"]) == set(schema["properties"])
