import hashlib
import secrets
import time
import uuid

import httpx
from fastapi import Depends, Header, HTTPException
from sqlalchemy import (
    JSON,
    Column,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    delete,
    event,
    insert,
    select,
    update,
)
from sqlalchemy.ext.asyncio import create_async_engine

from .config import settings as cfg
from .domain import Trip, by_id
from .points import pois


def snapshot(trip: Trip):
    content = trip.model_dump(mode="json")
    content["destinations"] = [
        by_id[k] for k in [trip.request.origin, *trip.request.destinations]
    ]
    content["pins"] = [pois[k] for k in trip.atlas.pins]
    return content


db = create_async_engine(cfg.database_url)
if db.dialect.name == "sqlite":

    @event.listens_for(db.sync_engine, "connect")
    def fk(conn, _):
        conn.execute("PRAGMA foreign_keys=ON")


meta = MetaData()
trips = Table(
    "trips",
    meta,
    Column("id", String, primary_key=True),
    Column("owner", String, index=True),
    Column("revision", Integer),
    Column("content", JSON),
)
members = Table(
    "trip_members",
    meta,
    Column("trip", ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True),
    Column("uid", String, primary_key=True),
    Column("role", String),
)
invites = Table(
    "trip_invitations",
    meta,
    Column("digest", String, primary_key=True),
    Column("trip", ForeignKey("trips.id", ondelete="CASCADE")),
    Column("role", String),
    Column("expires", Integer),
)
versions = Table(
    "trip_versions",
    meta,
    Column("trip", ForeignKey("trips.id", ondelete="CASCADE"), primary_key=True),
    Column("revision", Integer, primary_key=True),
    Column("content", JSON),
)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


async def identity(authorization: str = Header("")):
    token = authorization.removeprefix("Bearer ")
    if cfg.demo and token.startswith("guest-") and len(token) == 42:
        return digest(token), False
    if (
        cfg.supabase_url
        and cfg.supabase_anon_key
        and authorization.startswith("Bearer ")
    ):
        try:
            async with httpx.AsyncClient(timeout=6) as c:
                r = await c.get(
                    cfg.supabase_url + "/auth/v1/user",
                    headers={
                        "apikey": cfg.supabase_anon_key,
                        "Authorization": authorization,
                    },
                )
                if r.status_code == 200:
                    data = r.json()
                    return str(uuid.UUID(data["id"])), data.get("app_metadata", {}).get(
                        "role"
                    ) == "admin"
        except (httpx.HTTPError, ValueError, KeyError):
            pass
    raise HTTPException(401, "Sign in required")


async def user(info=Depends(identity)):
    return info[0]


async def read(c, id, uid, roles=("owner", "editor", "viewer")):
    row = (await c.execute(select(trips).where(trips.c.id == id))).first()
    if not row:
        raise HTTPException(404, "Trip not found")
    role = (
        "owner"
        if row.owner == uid
        else await c.scalar(
            select(members.c.role).where(members.c.trip == id, members.c.uid == uid)
        )
    )
    if role not in roles:
        raise HTTPException(403, "Access denied")
    return dict(
        **Trip.model_validate(row.content).report(),
        pins=row.content.get("pins",[]),
        destinations=row.content.get("destinations",[]),
        id=id,
        role=role,
        revision=row.revision,
    )


async def create(c, uid, trip: Trip):
    id = str(uuid.uuid4())
    await c.execute(
        insert(trips).values(id=id, owner=uid, revision=1, content=snapshot(trip))
    )
    return await read(c, id, uid)


async def save(c, id, uid, rev, trip: Trip):
    current = await read(c, id, uid, ("owner", "editor"))
    if rev != current["revision"]:
        raise HTTPException(409, "Changes detected. Reload before editing.")
    r = await c.execute(
        update(trips)
        .where(trips.c.id == id, trips.c.revision == rev)
        .values(content=snapshot(trip), revision=rev + 1)
    )
    if not r.rowcount:
        raise HTTPException(409, "Reload to resolve changes")
    await c.execute(
        insert(versions).values(
            trip=id,
            revision=rev,
            content=snapshot(Trip.model_validate(current)),
        )
    )
    return await read(c, id, uid)


async def invite(c, id, uid, role):
    await read(c, id, uid, ("owner",))
    token = secrets.token_urlsafe(32)
    await c.execute(
        insert(invites).values(
            digest=digest(token), role=role, trip=id, expires=int(time.time()) + 86400
        )
    )
    return token


async def join(c, token, uid):
    row = (
        await c.execute(
            delete(invites)
            .where(invites.c.digest == digest(token), invites.c.expires > time.time())
            .returning(invites.c.trip, invites.c.role)
        )
    ).first()
    if not row:
        raise HTTPException(404, "Invitation expired or used")
    if await c.scalar(select(trips.c.owner).where(trips.c.id == row.trip)) == uid:
        raise HTTPException(400, "Already owner")
    await c.execute(
        delete(members).where(members.c.trip == row.trip, members.c.uid == uid)
    )
    await c.execute(insert(members).values(trip=row.trip, uid=uid, role=row.role))
    return row.trip
