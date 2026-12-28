"""Manual, attributed government notices. Missing notices never imply unrestricted access."""

import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, HttpUrl, model_validator
from sqlalchemy import Column, Date, String, Table, insert, select, update

from .domain import by_id
from .providers import now
from .storage import db, identity, meta

router = APIRouter()
table = Table(
    "travel_advisories",
    meta,
    Column("id", String, primary_key=True),
    Column("area", String, index=True),
    Column("message", String),
    Column("source_url", String),
    Column("expires", Date),
    Column("created_at", String),
    Column("author", String),
    Column("withdrawn_by", String),
)


def today():
    return datetime.now(timezone(timedelta(hours=6))).date()


class Notice(BaseModel):
    area: str
    message: str = Field(min_length=5, max_length=800)
    source_url: HttpUrl
    expires: date

    @model_validator(mode="after")
    def validate(self):
        u = self.source_url
        if (
            u.scheme != "https"
            or not u.host
            or not u.host.endswith(".gov.bd")
            or u.username
            or u.password
        ):
            raise ValueError("Link directly to a government notice")
        if self.area not in by_id or self.expires < today():
            raise ValueError("Check location and expiry")
        return self


async def admin(info=Depends(identity)):
    if not info[1]:
        raise HTTPException(403, "Administrator access required")
    return info[0]


async def active(ids=None):
    stmt = select(
        table.c.id,
        table.c.area,
        table.c.message,
        table.c.source_url,
        table.c.created_at,
        table.c.expires,
    ).where(table.c.withdrawn_by.is_(None), table.c.expires >= today())
    if ids:
        keys = set()
        for k in ids:
            while k in by_id:
                keys.add(k)
                k = by_id[k]["parent"]
        stmt = stmt.where(table.c.area.in_(keys))
    async with db.connect() as c:
        return [
            dict(row)
            for row in (
                await c.execute(stmt.order_by(table.c.created_at.desc()))
            ).mappings()
        ]


@router.get("/travel-advisories")
async def list_notices(id: str | None = None):
    return await active([id] if id else None)


@router.post("/admin/advisories")
async def publish(body: Notice, author=Depends(admin)):
    async with db.begin() as c:
        await c.execute(
            insert(table).values(
                id=str(uuid.uuid4()),
                author=author,
                area=body.area,
                message=body.message,
                source_url=str(body.source_url),
                expires=body.expires,
                created_at=now(),
            )
        )
    return True


@router.delete("/admin/advisories/{id}")
async def withdraw(id: str, author=Depends(admin)):
    async with db.begin() as c:
        result = await c.execute(
            update(table)
            .where(table.c.id == id, table.c.withdrawn_by.is_(None))
            .values(withdrawn_by=author)
        )
        if not result.rowcount:
            raise HTTPException(404, "Notice not found")
    return True
