import json

import pytest

from app.documents.registry import (
    NDA_ID,
    PROJECT_DIR,
    SHARED_TERM_IDS,
    all_term_ids,
    documents,
)

OTHER_DOCUMENTS = [spec for spec in documents().values() if spec.id != NDA_ID]


def test_every_catalog_document_is_available_except_the_nda_cover_page():
    catalog = json.loads((PROJECT_DIR / "catalog.json").read_text(encoding="utf-8"))["templates"]
    templates = {spec.template for spec in documents().values()}

    missing = {entry["filename"] for entry in catalog} - templates
    assert missing == {"templates/Mutual-NDA-coverpage.md"}
    assert len(documents()) == 11


def test_documents_take_their_name_and_description_from_the_catalog():
    csa = documents()["csa"]
    assert csa.name == "Cloud Service Agreement"
    assert csa.description.startswith("Standard Terms for selling and buying SaaS")
    assert documents()[NDA_ID].name == "Mutual Non-Disclosure Agreement"


@pytest.mark.parametrize("spec", OTHER_DOCUMENTS, ids=lambda spec: spec.id)
def test_each_document_has_two_parties_and_described_key_terms(spec):
    assert spec.parties is not None and all(spec.parties)
    assert (PROJECT_DIR / spec.template).is_file()
    for term in spec.keyTerms:
        assert term.label and term.description.endswith(".")


@pytest.mark.parametrize("spec", OTHER_DOCUMENTS, ids=lambda spec: spec.id)
def test_key_terms_appear_in_the_template(spec):
    """Guards against documents.json drifting from the template it describes."""
    template = (PROJECT_DIR / spec.template).read_text(encoding="utf-8")
    for term in spec.keyTerms:
        if term.id == "agreement" and spec.id in ("sla", "ai-addendum"):
            continue  # Added by us: which agreement these addenda add to.
        # Templates use the singular and plural forms, e.g. "Company Covered Claim(s)".
        assert f">{term.label.removesuffix('s')}" in template, f"{spec.id}: {term.label}"


def test_the_shared_terms_mean_the_same_thing_everywhere():
    labels = {
        term.label
        for spec in documents().values()
        for term in spec.keyTerms
        if term.id in SHARED_TERM_IDS and term.id != "effectiveDate"
    }
    assert labels == {"Governing Law", "Chosen Courts"}
    assert len(all_term_ids()) == len(set(all_term_ids()))
