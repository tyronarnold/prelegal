"""The one place that calls the LLM: LiteLLM, via OpenRouter, with Cerebras as the inference provider."""

import os
from collections.abc import Callable
from typing import TypeVar

from pydantic import BaseModel

MODEL = "openrouter/anthropic/claude-haiku-5.5"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
TIMEOUT_SECONDS = 30

T = TypeVar("T", bound=BaseModel)

Message = dict[str, str]
"""A chat message for the LLM: {"role": "system" | "user" | "assistant", "content": ...}."""

StructuredCompleter = Callable[[list[Message], type[T]], T]


class LLMNotConfigured(Exception):
    """No OpenRouter API key is set, so the LLM cannot be called."""


class LLMError(Exception):
    """The LLM call failed or returned something that does not fit the expected schema."""


def complete_structured(messages: list[Message], schema: type[T]) -> T:
    """Sends `messages` to the LLM and returns its reply parsed as `schema` (Structured Outputs)."""
    if not os.environ.get("OPENROUTER_API_KEY"):
        raise LLMNotConfigured("OPENROUTER_API_KEY is not set.")

    # Imported here because litellm is slow to import and only needed once a chat begins.
    from litellm import completion

    try:
        response = completion(
            model=MODEL,
            messages=messages,
            response_format=schema,
            reasoning_effort="low",
            extra_body=EXTRA_BODY,
            timeout=TIMEOUT_SECONDS,
        )
        return schema.model_validate_json(response.choices[0].message.content)
    except Exception as error:
        raise LLMError(f"The LLM call failed: {error}") from error


def get_completer() -> StructuredCompleter:
    """FastAPI dependency for the LLM call, so tests can replace it with a fake."""
    return complete_structured
