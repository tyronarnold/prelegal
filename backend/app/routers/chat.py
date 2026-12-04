import logging
from datetime import date
from typing import Literal, Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from app.documents import nda
from app.llm import LLMError, LLMNotConfigured, StructuredCompleter, get_completer

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")

# The frontend applies the same limits (frontend/lib/chat/api.ts).
MAX_MESSAGE_LENGTH = 4000
MAX_MESSAGES = 100


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    """The conversation so far, oldest first, ending with the user's new message."""
    fields: nda.NdaFields
    """The NDA's current field values."""
    today: date
    """The user's local date, for defaults and relative dates such as "tomorrow"."""

    @model_validator(mode="after")
    def ends_with_user_message(self) -> Self:
        if self.messages[-1].role != "user":
            raise ValueError("The last message must be from the user.")
        return self


class ChatResponse(BaseModel):
    reply: str
    fields: nda.NdaFields


@router.post("/chat")
def chat(
    request: ChatRequest, complete: StructuredCompleter = Depends(get_completer)
) -> ChatResponse:
    """One turn of the Mutual NDA chat: the assistant's reply and the NDA's updated fields."""
    history = [message.model_dump() for message in request.messages]
    try:
        result = complete(
            nda.build_messages(history, request.fields, request.today), nda.NdaChatReply
        )
    except LLMNotConfigured:
        logger.error("The chat was used, but OPENROUTER_API_KEY is not set.")
        raise HTTPException(503, "The AI assistant is not set up yet.")
    except LLMError:
        logger.exception("The chat's LLM call failed.")
        raise HTTPException(502, "The AI assistant could not reply. Please try again.")

    return ChatResponse(reply=result.reply, fields=nda.apply_update(request.fields, result.updates))
