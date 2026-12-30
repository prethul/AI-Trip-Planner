import json
import logging
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select

from . import atlas, coins, experience, providers
from . import storage as store
from .config import settings as cfg
from .domain import (
    Expense,
    RequestPlan,
    Trip,
    by_id,
    catalog,
    distance,
    places,
    settlements,
)
from .lodging import Stay, availability
from .notices import router as notice_router
from .workflow import planner


@asynccontextmanager
async def lifespan(app):
    if cfg.demo:
        async with store.db.begin() as c:
            await c.run_sync(store.meta.create_all)
    yield
    await store.db.dispose()


app = FastAPI(title="VromonAI", lifespan=lifespan)
api = APIRouter(prefix="/api/v1")
calls = defaultdict(deque)


def limit(key, cap):
    now = time.monotonic()
    q = calls[key]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= cap:
        return False
    q.append(now)
    return True


@app.middleware("http")
async def throttle(request: Request, call_next):
    if not limit(("ip", request.client.host if request.client else "-"), 180):
        return JSONResponse({"detail": "Slow down"}, 429)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=[cfg.frontend_url],
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)


async def quota(uid=Depends(store.user)):
    if not limit(("ai", uid), 10):
        raise HTTPException(429, "AI limit reached. Try in one minute.")
    return uid


def place(id):
    if id not in by_id:
        raise HTTPException(404, "Location unavailable")
    return by_id[id]


@api.get("/health")
async def health():
    async with store.db.connect() as c:
        await c.execute(select(1))
    return dict(
        status="ok",
        demo=cfg.demo,
        gemini=bool(cfg.gemini_api_key),
        places=bool(cfg.google_places_api_key),
        routes=bool(cfg.google_routes_api_key),
        booking=bool(
            cfg.hotel_provider_api_key
            and cfg.hotel_provider_base_url.startswith("https://")
        ),
    )


@api.get("/destinations")
def destinations():
    return places


@api.get("/destinations/nearby")
def nearby(id: str):
    return sorted(places, key=lambda d: distance(place(id), d))[:6]


@api.get("/destinations/{id}")
def destination(id: str):
    return place(id)


@api.get("/divisions")
@api.get("/districts")
@api.get("/upazilas")
def geography(request: Request, parent: str | None = None):
    level = request.url.path.split("/")[-1][:-1]
    return [
        d
        for d in catalog
        if d["type"] == level and (not parent or parent == d["parent"])
    ]


@api.get("/coins")
async def balance(uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await coins.wallet(c, uid)


@api.post("/ai/generations", dependencies=[Depends(quota)])
async def stream(prepared=Depends(coins.prepare)):
    p, generation, previous = prepared

    async def events():
        if previous:
            yield "data: " + json.dumps({"stage": "Saved", "trip": previous}) + "\n\n"
            return
        try:
            async for chunk in planner.astream({"plan": p}, stream_mode="updates"):
                for stage, data in chunk.items():
                    output = {"stage": stage}
                    if "report" in data:
                        output["trip"] = await generation.finish(data["report"])
                    if data.get("research"):
                        output["research"] = data["research"]
                    if data.get("observations"):
                        output["observations"] = data["observations"]
                    yield "data: " + json.dumps(output) + "\n\n"
        except HTTPException as exc:
            yield (
                "data: "
                + json.dumps({"error": exc.detail, "status": exc.status_code})
                + "\n\n"
            )
        except Exception as exc:
            logging.error(
                json.dumps(dict(event="planning_failed", error=type(exc).__name__))
            )
            yield 'data: {"error":"Generation failed. Check provider configuration and retry."}\n\n'

    return StreamingResponse(
        events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@api.post("/trips/generate", dependencies=[Depends(quota)])
async def generate(prepared=Depends(coins.prepare)):
    p, generation, previous = prepared
    if previous:
        return previous
    try:
        report = (await planner.ainvoke(dict(plan=p)))["report"]
    except Exception:
        raise HTTPException(503, "Planning unavailable")
    return await generation.finish(report)


@api.post("/trips")
async def create(trip: Trip, uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await store.create(c, uid, trip)


@api.get("/trips")
async def trips(uid=Depends(store.user), offset: int = Query(0, ge=0)):
    t, m = store.trips, store.members
    async with store.db.connect() as c:
        ids = (
            await c.scalars(
                select(t.c.id)
                .where(
                    (t.c.owner == uid)
                    | t.c.id.in_(select(m.c.trip).where(m.c.uid == uid))
                )
                .order_by(t.c.id)
                .limit(50)
                .offset(offset)
            )
        ).all()
        return [await store.read(c, id, uid) for id in ids]


@api.get("/trips/{id}")
@api.get("/trips/{id}/export")
async def trip(id: str, uid=Depends(store.user)):
    async with store.db.connect() as c:
        return await store.read(c, id, uid)


@api.patch("/trips/{id}")
async def patch(id: str, revision: int, trip: Trip, uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await store.save(c, id, uid, revision, trip)


@api.delete("/trips/{id}")
async def remove(id: str, uid=Depends(store.user)):
    async with store.db.begin() as c:
        await store.read(c, id, uid, ("owner",))
        await c.execute(delete(store.trips).where(store.trips.c.id == id))
    return True


@api.post("/trips/{id}/duplicate")
async def duplicate(id: str, uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await store.create(
            c, uid, Trip.model_validate(await store.read(c, id, uid))
        )


@api.post("/trips/{id}/invite")
async def invite(id: str, role: Literal["viewer", "editor"], uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await store.invite(c, id, uid, role)


class Invite(BaseModel):
    token: str


@api.post("/invitations/accept")
async def accept(body: Invite, uid=Depends(store.user)):
    async with store.db.begin() as c:
        return await store.join(c, body.token, uid)


@api.get("/trips/{id}/members")
async def members(id: str, uid=Depends(store.user)):
    async with store.db.connect() as c:
        await store.read(c, id, uid, ("owner",))
        return (
            (await c.execute(select(store.members).where(store.members.c.trip == id)))
            .mappings()
            .all()
        )


@api.delete("/trips/{id}/members/{member}")
async def revoke(id: str, member: str, uid=Depends(store.user)):
    m = store.members
    async with store.db.begin() as c:
        await store.read(c, id, uid, ("owner",))
        await c.execute(delete(m).where(m.c.trip == id, m.c.uid == member))
    return True


@api.post("/settlements")
def split(expenses: list[Expense]):
    return settlements(expenses)


@api.get("/trips/{id}/settlements")
async def balances(id: str, uid=Depends(store.user)):
    return (await trip(id, uid))["settlements"]


@api.get("/trips/{id}/expenses")
async def expenses(id: str, uid=Depends(store.user)):
    return (await trip(id, uid))["expenses"]


@api.post("/trips/{id}/expenses")
async def expense(id: str, revision: int, e: Expense, uid=Depends(store.user)):
    async with store.db.begin() as c:
        data = await store.read(c, id, uid)
        data["expenses"].append(e)
        return await store.save(c, id, uid, revision, Trip.model_validate(data))


@api.get("/weather/forecast")
async def forecast(id: str):
    return await providers.weather(place(id))


@api.post("/hotels/availability")
async def rates(body: Stay, uid=Depends(store.user)):
    return await availability(body)


@api.get("/hotels/search")
@api.get("/restaurants/search")
@api.get("/places/nearby")
async def search(
    request: Request,
    id: str,
    kind: Literal[
        "hotel",
        "resort_hotel",
        "restaurant",
        "tourist_attraction",
        "hospital",
        "police",
        "pharmacy",
        "train_station",
    ] = "hotel",
    radius: int = Query(10000, ge=500, le=50000),
    uid=Depends(store.user),
):
    if "/restaurants/" in request.url.path:
        kind = "restaurant"
    return await providers.search(place(id), kind, radius)


class Route(BaseModel):
    origin: str
    destination: str
    mode: Literal["DRIVE", "WALK"] = "DRIVE"


@api.post("/maps/routes")
@api.post("/transport/search")
async def route(body: Route, uid=Depends(store.user)):
    return await providers.route(place(body.origin), place(body.destination), body.mode)


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=1600)
    language: Literal["en", "bn"] = "en"
    trip: RequestPlan | None = None


@api.post("/ai/interpret", dependencies=[Depends(quota)])
async def interpret(body: experience.Description):
    return await experience.interpret(body)


@api.post("/places/photo", dependencies=[Depends(store.user)])
async def photo(body: experience.PhotoRequest):
    return await experience.photo(body)


@api.post("/ai/chat/stream", dependencies=[Depends(quota)])
async def chat_stream(body: Question):
    if not cfg.gemini_api_key:
        raise HTTPException(503, "Gemini is not configured.")
    return StreamingResponse(
        experience.conversation(body),
        media_type="text/event-stream",
        headers={"X-Accel-Buffering": "no"},
    )


@api.post("/ai/chat")
async def chat(body: Question, uid=Depends(quota)):
    if not cfg.gemini_api_key:
        raise HTTPException(503, "Gemini is not configured in this demo.")
    try:
        return await providers.generate(
            "Reply in the requested language. Only propose a budget or adult count when explicitly requested, otherwise leave null. "
            + body.model_dump_json(),
            providers.Answer,
        )
    except Exception:
        raise HTTPException(503, "Assistant temporarily unavailable")


@api.get("/admin")
async def admin(info=Depends(store.identity)):
    if not info[1]:
        raise HTTPException(403, "Administrator access required")
    async with store.db.connect() as c:
        count, owners = (
            await c.execute(
                select(
                    func.count(), func.count(func.distinct(store.trips.c.owner))
                ).select_from(store.trips)
            )
        ).one()
    return dict(
        trips=count,
        owners=owners,
        providers=await health(),
        recent_ai_requests=sum(
            sum(time.monotonic() - t < 60 for t in v)
            for k, v in calls.items()
            if k[0] == "ai"
        ),
    )


@api.post("/trips/{id}/replan")
async def replan(id: str, day: int, revision: int, uid=Depends(quota)):
    """Return an unsaved proposal. The same optimistic revision check applies on PATCH."""
    async with store.db.connect() as c:
        saved = await store.read(c, id, uid, ("owner", "editor"))
    if saved["revision"] != revision:
        raise HTTPException(409, "Refresh before replanning")
    trip = Trip.model_validate(saved)
    if not 0 <= day < len(trip.itinerary):
        raise HTTPException(422, "Invalid day")
    try:
        result = await planner.ainvoke({"plan": trip.request, "replan": day})
    except Exception:
        raise HTTPException(503, "Replanning unavailable")
    locked = [(i, x) for i, x in enumerate(trip.itinerary[day].activities) if x.locked]
    other = {
        x.title for i, d in enumerate(trip.itinerary) if i != day for x in d.activities
    }
    spots = {spot for d in places for spot in d["spots"]}
    items = [
        x
        for x in Trip.model_validate(result["report"]).itinerary[day].activities
        if x.title not in (other & spots)
        and x.title not in {v.title for _, v in locked}
    ]
    items = items[: 18 - len(locked)]
    for i, x in locked:
        items.insert(i, x)
    trip.itinerary[day].activities = items
    return trip.report()


api.include_router(notice_router)
api.include_router(atlas.router, dependencies=[Depends(store.user)])
api.post("/maps/advice", dependencies=[Depends(quota)])(atlas.advice)
app.include_router(api)
