"""Provider-neutral streaming adapter for production and portable restores."""

from __future__ import annotations

import asyncio
import os
from collections.abc import AsyncIterator
from typing import Any

from azure_client import deployment_name, get_client


def provider_name() -> str:
    return os.environ.get("AI_PROVIDER", "azure-openai").strip().lower()


def model_name() -> str:
    if provider_name() == "bedrock":
        return os.environ.get("BEDROCK_MODEL_ID", "")
    if provider_name() == "openai-compatible":
        return os.environ.get("OPENAI_COMPAT_MODEL", "")
    return deployment_name()


def provider_configured() -> bool:
    provider = provider_name()
    if provider == "bedrock":
        return bool(os.environ.get("BEDROCK_MODEL_ID") and os.environ.get("AWS_REGION"))
    if provider == "openai-compatible":
        return bool(os.environ.get("OPENAI_COMPAT_BASE_URL") and os.environ.get("OPENAI_COMPAT_MODEL"))
    return bool(os.environ.get("AZURE_OPENAI_ENDPOINT") or (
        os.environ.get("USE_APIM_GATEWAY", "").lower() in ("1", "true", "yes")
        and os.environ.get("APIM_GATEWAY_URL") and os.environ.get("APIM_SUBSCRIPTION_KEY")
    ))


async def stream_completion(messages: list[dict[str, Any]], max_tokens: int, reasoning_effort: str | None) -> AsyncIterator[dict[str, Any]]:
    provider = provider_name()
    if provider == "bedrock":
        async for item in _bedrock_stream(messages, max_tokens):
            yield item
        return
    if provider == "openai-compatible":
        async for item in _compatible_stream(messages, max_tokens, reasoning_effort):
            yield item
        return
    if provider != "azure-openai":
        raise RuntimeError(f"AI_PROVIDER no soportado: {provider}")
    client = await get_client()
    kwargs: dict[str, Any] = {
        "model": model_name(), "messages": messages, "max_completion_tokens": max_tokens,
        "stream": True, "stream_options": {"include_usage": True},
    }
    if reasoning_effort:
        kwargs["extra_body"] = {"reasoning_effort": reasoning_effort}
    stream = await client.chat.completions.create(**kwargs)
    async for chunk in stream:
        if getattr(chunk, "usage", None):
            usage = chunk.usage
            yield {"type": "usage", "prompt_tokens": getattr(usage, "prompt_tokens", None), "completion_tokens": getattr(usage, "completion_tokens", None)}
        if chunk.choices and getattr(chunk.choices[0].delta, "content", None):
            yield {"type": "delta", "text": chunk.choices[0].delta.content}


async def _compatible_stream(messages: list[dict[str, Any]], max_tokens: int, reasoning_effort: str | None) -> AsyncIterator[dict[str, Any]]:
    from openai import AsyncOpenAI

    base_url = os.environ["OPENAI_COMPAT_BASE_URL"].rstrip("/")
    if not base_url.endswith("/v1"):
        base_url += "/v1"
    client = AsyncOpenAI(
        base_url=base_url,
        api_key=os.environ.get("OPENAI_COMPAT_API_KEY", "not-required"),
    )
    kwargs: dict[str, Any] = {"model": model_name(), "messages": messages, "max_tokens": max_tokens, "stream": True}
    if reasoning_effort:
        kwargs["extra_body"] = {"reasoning_effort": reasoning_effort}
    stream = await client.chat.completions.create(**kwargs)
    async for chunk in stream:
        if chunk.choices and getattr(chunk.choices[0].delta, "content", None):
            yield {"type": "delta", "text": chunk.choices[0].delta.content}


async def _bedrock_stream(messages: list[dict[str, Any]], max_tokens: int) -> AsyncIterator[dict[str, Any]]:
    system, turns = _bedrock_messages(messages)
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[dict[str, Any] | BaseException | None] = asyncio.Queue()

    def emit(event: dict[str, Any] | BaseException | None) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, event)

    def consume_stream() -> None:
        try:
            import boto3

            client = boto3.client("bedrock-runtime", region_name=os.environ["AWS_REGION"])
            response = client.converse_stream(
                modelId=model_name(),
                system=system,
                messages=turns,
                inferenceConfig={"maxTokens": max_tokens},
            )
            for event in response["stream"]:
                emit(event)
        except BaseException as exc:  # Propagate provider failures to the async caller.
            emit(exc)
        finally:
            emit(None)

    producer = asyncio.create_task(asyncio.to_thread(consume_stream))
    while True:
        event = await queue.get()
        if event is None:
            break
        if isinstance(event, BaseException):
            raise event
        delta = event.get("contentBlockDelta", {}).get("delta", {}).get("text")
        if delta:
            yield {"type": "delta", "text": delta}
        usage = event.get("metadata", {}).get("usage")
        if usage:
            yield {"type": "usage", "prompt_tokens": usage.get("inputTokens"), "completion_tokens": usage.get("outputTokens")}
    await producer


def _bedrock_messages(messages: list[dict[str, Any]]) -> tuple[list[dict[str, str]], list[dict[str, Any]]]:
    """Convert OpenAI history to Bedrock's user-first, strictly alternating contract."""
    system = [{"text": str(item["content"])} for item in messages if item.get("role") == "system"]
    raw = [
        ("assistant" if item.get("role") == "assistant" else "user", str(item.get("content", "")))
        for item in messages if item.get("role") != "system" and item.get("content")
    ]
    if raw and raw[0][0] == "assistant":
        raw.insert(0, ("user", "Contexto previo para continuar la conversación:"))

    merged: list[tuple[str, str]] = []
    for role, text in raw:
        if merged and merged[-1][0] == role:
            merged[-1] = (role, f"{merged[-1][1]}\n{text}")
        else:
            merged.append((role, text))
    if not merged:
        merged = [("user", "Inicia la conversación.")]
    return system, [{"role": role, "content": [{"text": text}]} for role, text in merged]


async def warmup() -> None:
    if not provider_configured():
        return
    stream = stream_completion([{"role": "user", "content": "ok"}], 8, None)
    async for _ in stream:
        break
