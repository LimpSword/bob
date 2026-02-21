"""LLM factory — provider-agnostic via langchain's init_chat_model."""

import os
from dotenv import load_dotenv
from langchain.chat_models import init_chat_model

load_dotenv()

_llm = None


def get_llm():
    global _llm
    if _llm is None:
        provider = os.getenv("LLM_PROVIDER", "openai")
        model = os.getenv("LLM_MODEL", "gpt-4o-mini")
        _llm = init_chat_model(model, model_provider=provider)
    return _llm
