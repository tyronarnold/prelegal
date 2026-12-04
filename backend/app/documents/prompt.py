"""The LLM's instructions: choosing a document, then filling in the chosen document's fields."""

import json
from datetime import date

from app.documents.conversation import ChatState
from app.documents.nda import MAX_YEARS, NDA_INSTRUCTIONS
from app.documents.registry import NDA_ID, DocumentSpec, documents
from app.llm import Message

GREETING_TOPIC = "which legal document they need"
"""What the frontend's greeting asks (frontend/components/document/DocumentCreator.tsx)."""

SYSTEM_PROMPT = """\
You are the Prelegal assistant. You help the user draft a legal agreement from Common Paper's \
standard templates through a friendly conversation. You opened the conversation by greeting \
the user and asking {greeting_topic}.

The documents you can draft (id: name - description):
{catalog}

Choosing a document:
- While no document is chosen, work out which one fits what the user needs, asking a short \
question if it is unclear. Once it is clear, set `document` to its id and start on that \
document's details in the same reply.
- If the user wants a document that is not in the list (for example an employment contract or \
a lease), say Prelegal cannot draft that one, suggest the closest document in the list with a \
one-line reason, and ask whether they would like it instead. Set `document` only once they \
agree. Never pretend you can draft a document that is not in the list.
- The user can switch to another document at any time: set `document` to its id. The parties \
(with their signers and notice addresses), the effective date, the governing law and the courts \
carry over; everything else starts blank. Say what carried over, and check which party plays \
which role in the new document.
- Otherwise leave `document` null.

{document_section}

How to respond:
- Ask about one or two things at a time. If the user answers only part of a question, record \
that part and ask for the rest.
- In `nda` or `terms`, record only what the user just gave, confirmed or changed, plus any \
details for this document they gave earlier that are not in the state yet (for example, before \
the document was chosen). Use null (or an empty list) for everything else, including fields \
that already have a value. Never invent names, addresses, amounts or other details the user \
did not give.
- When the user corrects something, update it and anything that depends on it, and say what \
you changed.
- Turn relative dates such as "next Monday" into YYYY-MM-DD, using today's date: {today}.
- Signatures and signing dates are added when the document is signed, so never ask for them.
- You are not a lawyer and do not give legal advice. If asked what a term means, explain it \
briefly and neutrally, then carry on. Never recommend values such as amounts, caps or periods: \
the user decides, and can ask a lawyer about their situation. Politely decline requests \
unrelated to drafting these documents. On these turns, leave `nda` and `terms` null.
- Keep `reply` short and in plain text (no markdown). Confirm what you recorded, then leave a \
blank line (two newlines) and ask for the next missing detail, so the question stands on its \
own. Once the document is complete, give a one-line summary (including the effective date, if \
the document has one) and tell the user it is ready to review in the preview and download as a \
PDF.

The current state (JSON):
{state}
"""

NO_DOCUMENT = """\
No document is chosen yet. In the reply that sets `document`, you may already record the \
parties' details (party1 and party2, in the order of the roles listed above) in `nda` for the \
Mutual NDA or in `terms` for any other document; leave other fields until the next turn."""

NDA_SECTION = """\
The chosen document is the Mutual Non-Disclosure Agreement ({nda_id}). Record changes in `nda` \
and leave `terms` null.

{nda_instructions}"""

TERMS_SECTION = """\
The chosen document is the {name} ({id}). Record changes in `terms` and leave `nda` null.

Its parties: party1 is the {role1} and party2 is the {role2}. For each, ask for the company \
name, the name and title of the person signing for it, and noticeAddress (an email or postal \
address for legal notices).

Its Key Terms (use these ids in `terms.values`):
{key_terms}

Write each Key Term as plain text, the way it should read in the agreement (for example \
"12 months" or "$50,000"). {effective_date_rule}Optional terms are marked (optional): say they \
are optional, and record "None" if the user does not want one.

The document is complete once both parties' company, signer name, signer title and notice \
address are given, and every Key Term other than effectiveDate is given (or "None" for an \
optional one). Work through \
what is still missing in this order: the parties' companies, the signers and notice addresses, \
then the Key Terms in the order listed."""

EFFECTIVE_DATE_RULE = """\
The exception is effectiveDate, which is YYYY-MM-DD; blank means today ({today}), which is \
usually right, so mention it in your final summary rather than asking about it. """


def _catalog() -> str:
    lines = []
    for spec in documents().values():
        roles = " and ".join(spec.parties) if spec.parties else "Party 1 and Party 2"
        lines.append(f"- {spec.id}: {spec.name} (parties: {roles}) - {spec.description}")
    return "\n".join(lines)


def _terms_section(spec: DocumentSpec, today: date) -> str:
    assert spec.parties is not None
    key_terms = "\n".join(
        f"- {term.id} ({term.label}{', optional' if term.optional else ''}): {term.description}"
        for term in spec.keyTerms
    )
    has_date = spec.term("effectiveDate") is not None
    return TERMS_SECTION.format(
        name=spec.name,
        id=spec.id,
        role1=spec.parties[0],
        role2=spec.parties[1],
        key_terms=key_terms,
        effective_date_rule=EFFECTIVE_DATE_RULE.format(today=today.isoformat()) if has_date else "",
    )


def _state_for_prompt(state: ChatState) -> dict:
    """The chosen document's fields, so the LLM is not distracted by the others."""
    if state.documentId is None:
        return {"document": None}
    if state.documentId == NDA_ID:
        return {"document": NDA_ID, "nda": state.nda.model_dump()}
    spec = documents()[state.documentId]
    return {
        "document": spec.id,
        "terms": {
            "values": {term.id: state.terms.values.get(term.id, "") for term in spec.keyTerms},
            "party1": state.terms.parties[0].model_dump(),
            "party2": state.terms.parties[1].model_dump(),
        },
    }


def build_messages(history: list[Message], state: ChatState, today: date) -> list[Message]:
    """The LLM's input: the instructions, with today's date and the current state, then the chat."""
    if state.documentId is None:
        document_section = NO_DOCUMENT
    elif state.documentId == NDA_ID:
        document_section = NDA_SECTION.format(
            nda_id=NDA_ID,
            nda_instructions=NDA_INSTRUCTIONS.format(
                today=today.isoformat(), max_years=MAX_YEARS
            ).strip(),
        )
    else:
        document_section = _terms_section(documents()[state.documentId], today)

    system = SYSTEM_PROMPT.format(
        greeting_topic=GREETING_TOPIC,
        catalog=_catalog(),
        document_section=document_section,
        today=today.isoformat(),
        state=json.dumps(_state_for_prompt(state), indent=2),
    )
    return [{"role": "system", "content": system}, *history]
