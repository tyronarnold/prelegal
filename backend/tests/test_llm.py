from types import SimpleNamespace

import litellm
import pytest
from pydantic import BaseModel

from app.llm import EXTRA_BODY, MODEL, LLMError, LLMNotConfigured, complete_structured


class Answer(BaseModel):
    text: str


def fake_response(content: str):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


@pytest.fixture
def api_key(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")


def test_calls_the_model_through_openrouter_on_cerebras_with_structured_output(
    monkeypatch, api_key
):
    calls = []

    def completion(**kwargs):
        calls.append(kwargs)
        return fake_response('{"text": "hello"}')

    monkeypatch.setattr(litellm, "completion", completion)
    messages = [{"role": "user", "content": "Hi"}]

    assert complete_structured(messages, Answer) == Answer(text="hello")

    [kwargs] = calls
    assert kwargs["model"] == MODEL == "openrouter/anthropic/claude-haiku-5.5"
    assert kwargs["extra_body"] == EXTRA_BODY == {"provider": {"order": ["cerebras"]}}
    assert kwargs["response_format"] is Answer
    assert kwargs["reasoning_effort"] == "low"
    assert kwargs["messages"] == messages
    assert kwargs["timeout"] > 0


def test_raises_when_no_api_key_is_set(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.setattr(litellm, "completion", lambda **_: pytest.fail("must not call the LLM"))

    with pytest.raises(LLMNotConfigured):
        complete_structured([{"role": "user", "content": "Hi"}], Answer)


def test_raises_llm_error_when_the_reply_does_not_fit_the_schema(monkeypatch, api_key):
    monkeypatch.setattr(litellm, "completion", lambda **_: fake_response('{"wrong": 1}'))

    with pytest.raises(LLMError):
        complete_structured([{"role": "user", "content": "Hi"}], Answer)


def test_raises_llm_error_when_the_provider_fails(monkeypatch, api_key):
    def completion(**_):
        raise litellm.exceptions.APIConnectionError(
            message="down", llm_provider="openrouter", model=MODEL
        )

    monkeypatch.setattr(litellm, "completion", completion)

    with pytest.raises(LLMError):
        complete_structured([{"role": "user", "content": "Hi"}], Answer)
