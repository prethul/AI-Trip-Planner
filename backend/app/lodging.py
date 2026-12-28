"""Read-only boundary for a contracted provider gateway. No reservations."""

from datetime import date, datetime, timezone
from typing import Annotated, Literal

import httpx
from pydantic import AwareDatetime, BaseModel, Field, HttpUrl, model_validator

from .config import settings
from .providers import now

PlaceID = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,255}$")]


class Stay(BaseModel):
    check_in: date
    check_out: date
    guests: int = Field(ge=1, le=80)
    rooms: int = Field(ge=1, le=40)
    place_ids: list[PlaceID] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def valid(self):
        if (
            not 1 <= (self.check_out - self.check_in).days <= 30
            or self.guests < self.rooms
            or len(set(self.place_ids)) != len(self.place_ids)
        ):
            raise ValueError("Check nights, rooms and guests")
        return self


class Offer(BaseModel):
    place_id: PlaceID
    available: bool = Field(strict=True)
    currency: Literal["BDT"]
    total_poisha: int | None = Field(default=None, gt=0, strict=True, le=10**12)
    expires_at: AwareDatetime
    source_url: HttpUrl


class Confirmation(BaseModel):
    provider: str = Field(min_length=1, max_length=100)
    stay: Stay
    offers: list[Offer] = Field(max_length=12)


async def availability(stay: Stay):
    url = settings.hotel_provider_base_url.rstrip("/")
    if not url.startswith("https://") or not settings.hotel_provider_api_key:
        return None
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            response = await client.post(
                url + "/availability",
                json=stay.model_dump(mode="json"),
                headers={"Authorization": "Bearer " + settings.hotel_provider_api_key},
            )
            response.raise_for_status()
            result = Confirmation.model_validate(response.json())
            if result.stay != stay:
                return None
            offers = {}
            for x in result.offers:
                if (
                    x.place_id not in stay.place_ids
                    or x.place_id in offers
                    or x.source_url.scheme != "https"
                ):
                    return None
                if x.expires_at <= datetime.now(timezone.utc):
                    continue
                offers[x.place_id] = dict(
                    provider=result.provider,
                    retrieved_at=now(),
                    verification_status="provider confirmed",
                    data_status="retrieved",
                    price_status="confirmed"
                    if x.available and x.total_poisha
                    else "unavailable",
                    source_url=str(x.source_url),
                    available=x.available,
                    total_poisha=x.total_poisha if x.available else None,
                    expires_at=x.expires_at,
                )
            return offers
    except (ValueError, httpx.HTTPError):
        return None
