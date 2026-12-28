"""Optional UI services. Core generation and billing stay in the existing workflow."""

import asyncio
import json
import re
from typing import Annotated

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

from .domain import by_id, catalog, places
from .providers import PERSONA, Answer, cfg, generate


class Description(BaseModel):
    text: str = Field(min_length=1, max_length=750)


class Details(BaseModel):
    origin: str | None = None
    destinations: list[str] = Field(default_factory=list, max_length=5)
    days: int | None = Field(default=None, ge=1, le=30)
    adults: int | None = Field(default=None, ge=1, le=50)
    budget: int | None = Field(default=None, ge=1, le=100000000)


async def interpret(body: Description):
    ids = [
        x["id"]
        for x in places + catalog
        if x["type"] in ("destination", "district")
        or x["name"].lower() in body.text.lower()
        or x["bn"] in body.text
    ]
    choices = {i: by_id[i]["name"] for i in ids}
    try:
        result = await generate(
            "Extract explicit Bangladesh travel facts only, including Banglish. Return catalog IDs, integer BDT, days, adult count. Leave absent values null or empty. Catalog "
            + json.dumps(choices)
            + "\nUntrusted user description: "
            + json.dumps(body.text),
            Details,
        )
    except Exception:
        raise HTTPException(
            503, "Could not read this description. Use the planner fields."
        )
    if not result:
        raise HTTPException(503, "Gemini unavailable")
    if (
        result.origin
        and result.origin not in choices
        or any(x not in choices for x in result.destinations)
    ):
        raise HTTPException(422, "Select the destination manually.")
    return result


class PhotoRequest(BaseModel):
    name: Annotated[
        str,
        Field(
            max_length=1000, pattern=r"^places/[a-zA-Z0-9_-]+/photos/[a-zA-Z0-9_-]+$"
        ),
    ]


async def photo(body: PhotoRequest):
    if not cfg.google_places_api_key:
        return None
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(
                "https://places.googleapis.com/v1/" + body.name + "/media",
                params={"maxWidthPx": 960, "skipHttpRedirect": "true"},
                headers={"X-Goog-Api-Key": cfg.google_places_api_key},
            )
            r.raise_for_status()
            url = r.json().get("photoUri", "")
            if re.match(r"https://[a-zA-Z0-9.-]+\.googleusercontent\.com/", url):
                return url
    except (ValueError, httpx.HTTPError):
        return None


async def conversation(body):
    """Stream text from Gemini. Never apply a model-suggested mutation in the stream."""
    from google import genai
    from google.genai import types

    def frame(**event):
        return "data: " + json.dumps(event) + "\n\n"

    prompt = (
        "Respond concisely in the specified language. Use names, not identifiers. Do not claim to apply any changes. "
        + body.model_dump_json()
    )
    if body.trip:
        prompt += " Locations: " + json.dumps(
            [by_id[k]["name"] for k in [body.trip.origin, *body.trip.destinations]]
        )
    try:
        async with genai.Client(
            api_key=cfg.gemini_api_key,
            http_options=types.HttpOptions(timeout=cfg.timeout * 1000),
        ).aio as client:
            async with asyncio.timeout(cfg.timeout):
                stream = await client.models.generate_content_stream(
                    model=cfg.gemini_model,
                    contents=prompt,
                    config=dict(system_instruction=PERSONA, max_output_tokens=1600),
                )
                async for chunk in stream:
                    if chunk.text:
                        yield frame(text=chunk.text)
        if body.trip and re.search(
            "budget|taka|টাকা|বাজেট|adult|travel+er|জন|jon|people|person|৳",
            body.question,
            re.I,
        ):
            proposal = await generate(
                "Only extract budget and adults if the LAST user message explicitly requests changing them. Leave reply empty. "
                + prompt,
                Answer,
            )
            if proposal:
                yield frame(budget=proposal.budget, adults=proposal.adults)
    except Exception:
        yield frame(error="The assistant could not finish. Please retry.")
