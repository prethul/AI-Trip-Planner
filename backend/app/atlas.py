"""Local Bangladesh POI index and bounded, profile-specific OSRM queries."""

import asyncio
import json
import math
import time
from collections import OrderedDict
from datetime import date
from itertools import permutations
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, String, Table, delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from . import providers, storage, workflow
from .config import settings as cfg
from .domain import RequestPlan, Road, Trip, by_id, distance, places, restricted
from .notices import active
from .points import grid, pois

router = APIRouter(prefix="/maps")
favorites = Table(
    "map_favorites",
    storage.meta,
    Column("uid", String, primary_key=True),
    Column("place", String, primary_key=True),
)


@router.get("/favorites")
async def bookmarks(uid=Depends(storage.user)):
    async with storage.db.connect() as c:
        keys = await c.scalars(select(favorites.c.place).where(favorites.c.uid == uid))
        return [
            by_id[k] if k in by_id else pois[k] for k in keys if k in by_id or k in pois
        ]


@router.post("/favorites/{key}")
async def bookmark(key: str, uid=Depends(storage.user)):
    if key not in by_id and key not in pois:
        raise HTTPException(404, "Unknown place")
    async with storage.db.begin() as c:
        insert = sqlite_insert if c.dialect.name == "sqlite" else pg_insert
        await c.execute(
            insert(favorites).values(uid=uid, place=key).on_conflict_do_nothing()
        )
    return True


@router.delete("/favorites/{key}")
async def unbookmark(key: str, uid=Depends(storage.user)):
    async with storage.db.begin() as c:
        await c.execute(
            delete(favorites).where(favorites.c.uid == uid, favorites.c.place == key)
        )
    return True


Mode = Literal["car", "walk", "motorcycle"]
Category = Literal[
    "attraction",
    "hotel",
    "restaurant",
    "cafe",
    "hospital",
    "police",
    "fire_station",
    "pharmacy",
    "atm",
    "bus_station",
    "railway_station",
    "fuel",
    "emergency",
]


class Nearby(BaseModel):
    lat: float = Field(ge=20, le=27)
    lon: float = Field(ge=88, le=93)
    radius: Literal[1, 5, 10, 25, 50] = 10
    category: Category = "attraction"


@router.post("/nearby")
def nearby(q: Nearby):
    center = q.model_dump()
    kinds = (
        {"hospital", "police", "fire_station", "pharmacy"}
        if q.category == "emergency"
        else {q.category}
    )
    out = []
    for i in range(
        int((q.lat - q.radius / 100) * 10), int((q.lat + q.radius / 100) * 10) + 1
    ):
        for j in range(
            int((q.lon - q.radius / 98) * 10), int((q.lon + q.radius / 98) * 10) + 1
        ):
            for p in grid.get((i, j), []):
                if p["kind"] in kinds and (km := distance(center, p)) <= q.radius:
                    out.append(dict(**p, km=round(km, 3)))
    return sorted(out, key=lambda p: p["km"])[:60]


@router.post("/pins")
def pins(ids: list[str]):
    if len(ids) > 80:
        raise HTTPException(422, "Too many places")
    return [pois[k] for k in dict.fromkeys(ids) if k in pois]


class Corridor(BaseModel):
    samples: list[tuple[float, float]] = Field(min_length=1, max_length=150)


@router.post("/along")
def along(q: Corridor):
    found = {}
    for lat, lon in q.samples:
        if not (20 <= lat <= 27 and 88 <= lon <= 93):
            continue
        for p in nearby(Nearby(lat=lat, lon=lon, category="restaurant", radius=1)):
            if p["id"] not in found or p["km"] < found[p["id"]]["km"]:
                found[p["id"]] = p
    return sorted(found.values(), key=lambda p: p["km"])[:60]


cache = OrderedDict()
gate = asyncio.Lock()
last_call = 0.0


def server(mode):
    base = getattr(cfg, "osrm_" + mode + "_url")
    if base is None and cfg.demo:
        return "https://router.project-osrm.org"
    return base


@router.get("/profiles")
def profiles():
    return [m for m in ("car", "walk", "motorcycle") if server(m)]


async def osrm(mode, ids, service="route"):
    global last_call
    base = server(mode)
    if not base:
        raise HTTPException(503, "Routing profile unavailable")
    if any(k not in by_id for k in ids):
        raise HTTPException(422, "Unknown stop")
    key = (base, mode, tuple(ids), service)
    async with gate:
        if key in cache and time.monotonic() - cache[key][0] < 3600:
            return cache[key][1]
        if "router.project-osrm.org" in base:
            await asyncio.sleep(max(0, 1.1 + last_call - time.monotonic()))
            last_call = time.monotonic()
        coords = ";".join(f"{by_id[k]['lon']},{by_id[k]['lat']}" for k in ids)
        profile = {"car": "driving", "walk": "walking", "motorcycle": "motorcycle"}[
            mode
        ]
        args = (
            {"alternatives": "true", "overview": "simplified", "geometries": "polyline"}
            if service == "route"
            else {}
        )
        try:
            async with httpx.AsyncClient(
                timeout=9,
                headers={"User-Agent": "VromonAI/1.0 Bangladesh trip planner"},
            ) as client:
                res = await client.get(
                    f"{base.rstrip('/')}/{service}/v1/{profile}/{coords}", params=args
                )
                res.raise_for_status()
                body = res.json()
                if body["code"] != "Ok" or any(
                    x["distance"] > 2000
                    for x in body.get("waypoints", body.get("sources", []))
                ):
                    raise ValueError
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise HTTPException(503, "No reliable route available") from None
        cache[key] = (time.monotonic(), body)
        if len(cache) > 256:
            cache.popitem(last=False)
        return body


class Leg(BaseModel):
    origin: str
    destination: str
    mode: Mode


@router.post("/road")
async def road(q: Leg):
    data = await osrm(q.mode, [q.origin, q.destination])
    try:
        routes = [
            Road(
                **q.model_dump(),
                km=round(x["distance"] / 1000, 2),
                minutes=math.ceil(x["duration"] / 60),
                line=x["geometry"],
                retrieved=date.today(),
            )
            for x in data["routes"][:3]
        ]
        if not routes:
            raise ValueError
        return routes
    except (ValueError, TypeError, KeyError):
        raise HTTPException(503, "Invalid routing response") from None


class RoutePlan(BaseModel):
    plan: RequestPlan
    mode: Mode


@router.post("/optimize")
async def optimize(q: RoutePlan):
    stops = q.plan.destinations
    if len(stops) < 2:
        raise HTTPException(422, "Select two or more stops")
    matrix = (await osrm(q.mode, [q.plan.origin, *stops], "table")).get("durations")

    def duration(order):
        path = [0, *order, 0]
        legs = [matrix[a][b] for a, b in zip(path, path[1:])]
        return sum(legs) if None not in legs else math.inf

    try:
        original = tuple(range(1, len(stops) + 1))
        best = min(permutations(original), key=duration)
        if not math.isfinite(duration(original)):
            raise ValueError
        return dict(
            destinations=[stops[i - 1] for i in best],
            saved=round((duration(original) - duration(best)) / 60),
        )
    except (IndexError, TypeError, ValueError, KeyError):
        raise HTTPException(503, "Travel times unavailable") from None


class Revision(BaseModel):
    revision: int
    plan: RequestPlan


@router.post("/preview/{id}")
async def preview(id: str, q: Revision, uid=Depends(storage.user)):
    async with storage.db.connect() as c:
        saved = await storage.read(c, id, uid, ("owner", "editor"))
    if saved["revision"] != q.revision:
        raise HTTPException(409, "Reload trip before changing route")
    old = Trip.model_validate(saved)
    p = q.plan
    if not p.destinations or (p.start, p.end) != (old.request.start, old.request.end):
        raise HTTPException(422, "Keep dates and at least one stop")
    state = dict(
        plan=p,
        stops=[by_id[k] for k in p.destinations],
        draft=None,
        held=[k for k in p.destinations if await active([k])],
    )
    fresh = Trip.model_validate(
        workflow.verify({**state, **workflow.budget(state)})["report"]
    )
    for day, previous in zip(fresh.itinerary, old.itinerary):
        for i, item in enumerate(previous.activities):
            if item.locked:
                day.activities = [x for x in day.activities if x.title != item.title]
                day.activities.insert(i, item)
        if len(day.activities) > 18:
            raise HTTPException(422, "Too many locked activities")
    old.request = p
    old.atlas.roads = []
    old.itinerary = fresh.itinerary
    old.mode = fresh.mode
    old.generated_at = fresh.generated_at
    return old.report()


class Ask(RoutePlan):
    question: str = Field(min_length=1, max_length=500)
    focus: str


class Decision(BaseModel):
    action: Literal["route", "nearby", "optimize", "along", "weather"]
    origin: str | None = None
    destinations: list[str] = Field(default_factory=list, max_length=5)
    category: Category = "attraction"
    radius: Literal[1, 5, 10, 25, 50] = 10
    days: int | None = Field(default=None, ge=1, le=30)


async def advice(q: Ask):
    if not cfg.gemini_api_key:
        raise HTTPException(503, "Gemini unavailable")
    if q.focus not in by_id:
        raise HTTPException(422, "Unknown place")
    p = q.plan
    weather = await providers.weather(by_id[q.focus])
    ids = [p.origin, *p.destinations, p.origin]
    roads = []
    if p.destinations and server(q.mode):
        for a, b in zip(ids, ids[1:]):
            try:
                roads.append(
                    (await road(Leg(origin=a, destination=b, mode=q.mode)))[
                        0
                    ].model_dump(exclude={"line"}, mode="json")
                )
            except HTTPException:
                break
    options = {
        x["id"]: x["name"]
        for x in [*places, *by_id.values()]
        if x["type"] in ("district", "destination") or x["id"] in ids
    }
    context = dict(
        preferences=p.model_dump(mode="json"),
        focus=q.focus,
        weather=(weather or {}).get("data"),
        measured_legs=roads,
        profile=q.mode,
        choices=options,
        question=q.question,
    )
    try:
        result = await providers.generate(
            "Select a map action. Use only supplied IDs. Prefer affordable short routes using budget, party, days, preferred mode and available measured legs. For bad weather propose a nearby alternative to review, never claim its safety. Use along for restaurants along route, optimize for faster order, nearby for local search. Return full proposed destination list for route or weather only. "
            + json.dumps(context, ensure_ascii=False),
            Decision,
        )
    except Exception:
        raise HTTPException(503, "Assistant unavailable") from None
    if not result:
        raise HTTPException(503, "Suggestion unavailable")
    if result.origin and result.origin not in options:
        raise HTTPException(422, "Unknown origin")
    if result.action in ("route", "weather"):
        if not result.destinations or len(set(result.destinations)) != len(
            result.destinations
        ):
            raise HTTPException(422, "No suitable route")
        for k in result.destinations:
            if k not in options or k in restricted or await active([k]):
                raise HTTPException(422, "Destination unavailable")
    return result
