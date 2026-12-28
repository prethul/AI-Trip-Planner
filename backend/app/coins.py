"""One welcome grant per identity. A charge and its saved plan commit together."""

from dataclasses import dataclass
from uuid import UUID, uuid4

from fastapi import Depends, Header, HTTPException
from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKey,
    Integer,
    String,
    Table,
    insert,
    select,
    update,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from . import storage as store
from .config import settings
from .domain import RequestPlan, Trip
from .providers import now

WELCOME = 500
PRICE = 100
wallets = Table(
    "coin_wallets",
    store.meta,
    Column("uid", String, primary_key=True),
    Column("balance", Integer, nullable=False),
    Column("opened_at", String, nullable=False),
    CheckConstraint("balance >= 0"),
)
receipts = Table(
    "plan_receipts",
    store.meta,
    Column("uid", ForeignKey("coin_wallets.uid", ondelete="CASCADE"), primary_key=True),
    Column("request_id", String, primary_key=True),
    Column("fingerprint", String, nullable=False),
    Column("trip_id", ForeignKey("trips.id", ondelete="SET NULL"), unique=True),
    Column("cost", Integer, nullable=False),
    Column("created_at", String, nullable=False),
)


def summary(uid, balance):
    # Guest tokens are SHA-256 digests, Supabase subjects are UUIDs.
    simulated = settings.demo and len(uid) == 64
    return dict(
        balance=balance,
        welcome=WELCOME,
        price=PRICE if simulated or settings.gemini_api_key else 0,
        simulated=simulated,
    )


async def wallet(c, uid, lock=False):
    query = select(wallets.c.balance).where(wallets.c.uid == uid)
    if not lock:
        current = await c.scalar(query)
        if current is not None:
            return summary(uid, current)
    # The SQLite insert also serializes writers, including duplicate requests.
    add = sqlite_insert if c.dialect.name == "sqlite" else pg_insert
    await c.execute(
        add(wallets)
        .values(uid=uid, balance=WELCOME, opened_at=now())
        .on_conflict_do_nothing(index_elements=["uid"])
    )
    return summary(uid, await c.scalar(query.with_for_update()))


@dataclass(frozen=True)
class Generation:
    uid: str
    key: str
    fingerprint: str

    async def lookup(self, c, lock=False):
        info = await wallet(c, self.uid, lock)
        row = (
            await c.execute(
                select(receipts).where(
                    receipts.c.uid == self.uid, receipts.c.request_id == self.key
                )
            )
        ).first()
        if row:
            if row.fingerprint != self.fingerprint:
                raise HTTPException(
                    409, "Request key already used for a different plan"
                )
            if not row.trip_id:
                raise HTTPException(410, "This plan was deleted")
            return {**await store.read(c, row.trip_id, self.uid), "wallet": info}
        if info["balance"] < info["price"]:
            raise HTTPException(402, "Not enough coins to generate a trip.")
        return None

    async def finish(self, report):
        trip = Trip.model_validate(report)
        async with store.db.begin() as c:
            existing = await self.lookup(c, lock=True)
            if existing:
                return existing
            price = summary(self.uid, 0)["price"]
            balance = await c.scalar(
                update(wallets)
                .where(wallets.c.uid == self.uid, wallets.c.balance >= price)
                .values(balance=wallets.c.balance - price)
                .returning(wallets.c.balance)
            )
            if balance is None:
                raise HTTPException(402, "Not enough coins to generate a trip.")
            saved = await store.create(c, self.uid, trip)
            await c.execute(
                insert(receipts).values(
                    uid=self.uid,
                    request_id=self.key,
                    fingerprint=self.fingerprint,
                    trip_id=saved["id"],
                    cost=price,
                    created_at=now(),
                )
            )
            return {**saved, "wallet": summary(self.uid, balance)}


async def prepare(
    p: RequestPlan, uid=Depends(store.user), idempotency_key: UUID | None = Header(None)
):
    generation = Generation(
        uid, str(idempotency_key or uuid4()), store.digest(p.model_dump_json())
    )
    async with store.db.begin() as c:
        previous = await generation.lookup(c)
    return p, generation, previous
