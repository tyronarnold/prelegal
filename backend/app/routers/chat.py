import logging
from datetime import date
from typing import Literal, Self

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from app.documents.conversation import ChatReply, ChatState, apply_reply
from app.documents.prompt import build_messages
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
    state: ChatState
    """The chosen document (if any) and the current field values."""
    today: date
    """The user's local date, for defaults and relative dates such as "tomorrow"."""

    @model_validator(mode="after")
    def ends_with_user_message(self) -> Self:
        if self.messages[-1].role != "user":
            raise ValueError("The last message must be from the user.")
        return self


class ChatResponse(BaseModel):
    reply: str
    state: ChatState


@router.post("/chat")
def chat(
    request: ChatRequest, complete: StructuredCompleter = Depends(get_completer)
) -> ChatResponse:
    """One turn of the chat: the assistant's reply, and the state with its changes applied."""
    history = [message.model_dump() for message in request.messages]
    try:
        result = complete(build_messages(history, request.state, request.today), ChatReply)
    except LLMNotConfigured:
        logger.error("The chat was used, but OPENROUTER_API_KEY is not set.")
        raise HTTPException(503, "The AI assistant is not set up yet.")
    except LLMError:
        logger.exception("The chat's LLM call failed.")
        raise HTTPException(502, "The AI assistant could not reply. Please try again.")

    return ChatResponse(reply=result.reply, state=apply_reply(request.state, result))
