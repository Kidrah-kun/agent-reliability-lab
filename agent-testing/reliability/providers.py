"""Explicit opt-in REST providers. Credentials never enter the trial protocol."""
import json
import os
import re
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

KEYS = {"openai": "OPENAI_API_KEY", "anthropic": "ANTHROPIC_API_KEY", "gemini": "GEMINI_API_KEY"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def selection(target):
    provider, _, model = target.partition(":")
    if provider not in KEYS or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", model):
        raise ValueError("Choose openai, anthropic or gemini and an exact model ID")
    return provider, model


def chat(provider, payload):
    model = selection(provider + ":" + payload["model"])[1]
    key = os.environ.get(KEYS[provider])
    if not key:
        raise OSError("Provider credential unavailable")
    instruction, user = [m["content"] for m in payload["messages"]]
    instruction += " Valid actions are " + ", ".join(payload["format"]["properties"]["action"]["enum"])
    headers = {"Content-Type": "application/json"}
    if provider == "openai":
        url = "https://api.openai.com/v1/responses"
        headers["Authorization"] = "Bearer " + key
        body = dict(model=model, store=False, instructions=instruction, input=user,
                    max_output_tokens=512, text={"format": {"type": "json_schema",
                    "name": "decision", "schema": payload["format"], "strict": True}})
    elif provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers.update({"x-api-key": key, "anthropic-version": "2023-06-01"})
        body = dict(model=model, system=instruction, messages=[payload["messages"][1]],
                    max_tokens=512)
    else:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        headers["x-goog-api-key"] = key
        body = dict(contents=[{"role": "user", "parts": [{"text": instruction+"\n"+user}]}],
                    generationConfig={"responseMimeType": "application/json", "maxOutputTokens": 512})
    req = Request(url, json.dumps(body).encode(), headers)
    with build_opener(ProxyHandler({}), NoRedirect()).open(req, timeout=40) as response:
        result = json.loads(response.read(1048577))
    usage = result.get("usage") or {}
    counts = usage.get("input_tokens"), usage.get("output_tokens")
    version = result.get("model")
    if provider == "openai":
        if result["status"] != "completed":
            raise ValueError()
        parts = [p["text"] for m in result["output"] if m["type"] == "message"
                 for p in m["content"] if p["type"] == "output_text"]
    elif provider == "anthropic":
        if result["stop_reason"] != "end_turn":
            raise ValueError()
        parts = [p["text"] for p in result["content"] if p["type"] == "text"]
    else:
        candidate = result["candidates"][0]
        if candidate["finishReason"] != "STOP":
            raise ValueError()
        parts = [p["text"] for p in candidate["content"]["parts"] if not p.get("thought")]
        usage = result.get("usageMetadata") or {}
        counts = (usage.get("promptTokenCount"), usage.get("candidatesTokenCount", 0)
                  + usage.get("thoughtsTokenCount", 0) if "candidatesTokenCount" in usage else None)
        version = result.get("modelVersion")
    if len(parts) != 1:
        raise ValueError()
    return dict(message={"content": parts[0]}, prompt_eval_count=counts[0],
                eval_count=counts[1], version=version)
