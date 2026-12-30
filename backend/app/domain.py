import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .points import pois

catalog = json.loads(
    Path(__file__).with_name("catalog.json").read_text(encoding="utf8")
)
places = [x for x in catalog if x["type"] == "destination"]
by_id = {x["id"]: x for x in catalog}
landmarks = json.loads(Path(__file__).with_name("landmarks.json").read_text("utf8"))
by_id.update({x["id"]: x for x in landmarks})
restricted = {
    "saint-martins-island",
    "sundarbans",
    "sajek-valley",
    "bandarban",
    "rangamati",
    "kaptai",
    "tanguar-haor",
    "ratargul",
}


def distance(a, b):
    lat, lon, x, y = map(math.radians, [a["lat"], a["lon"], b["lat"], b["lon"]])
    return 12742 * math.asin(
        math.sqrt(
            math.sin((lat - x) / 2) ** 2
            + math.cos(lat) * math.cos(x) * math.sin((lon - y) / 2) ** 2
        )
    )


class RequestPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    origin: str
    destinations: list[str] = Field(default_factory=list, max_length=5)
    start: date
    end: date
    adults: int = Field(ge=1, le=50)
    children: int = Field(default=0, ge=0, le=30)
    budget: int = Field(gt=0, le=100000000)
    individual: bool = False
    language: Literal["en", "bn"] = "en"
    style: str = Field(default="Nature", max_length=60)
    hotel: str = Field(default="Standard", max_length=60)
    transport: str = Field(default="Mixed", max_length=60)
    food: str = Field(default="Local", max_length=60)

    @property
    def days(self):
        return (self.end - self.start).days + 1

    @property
    def people(self):
        return self.adults + self.children

    @property
    def total_budget(self):
        return self.budget * self.people if self.individual else self.budget

    @model_validator(mode="after")
    def validate_route(self):
        if not 1 <= self.days <= 30 or len(self.destinations) > self.days:
            raise ValueError("Allow 1–30 days and at least one day per stop")
        if any(k not in by_id for k in [self.origin, *self.destinations]):
            raise ValueError("Choose locations in Bangladesh")
        if len(set(self.destinations)) != len(self.destinations):
            raise ValueError("Duplicate stop")
        return self


def recommend(p):
    origin = by_id[p.origin]
    favor_nearby = p.style == "Student" or p.total_budget < 4000 * p.people

    def score(d):
        km = distance(origin, d)
        return km * (2 if favor_nearby else 1) - (80 if d["kind"] in p.style else 0)

    return min(
        (d for d in places if d["id"] not in restricted and distance(origin, d) > 5),
        key=score,
    )


def budgets(p, stops):
    # Illustrative planning allowances. Geographic separation only scales the transport reserve.
    chain = [by_id[p.origin], *stops, by_id[p.origin]]
    separation = sum(distance(a, b) for a, b in zip(chain, chain[1:]))
    n, d = p.people, p.days
    total = p.total_budget
    result = []
    for label, room, meal, rate, local, fun in [
        ("Economy", 1200, 450, 3, 200, 150),
        ("Balanced", 2500, 800, 5, 350, 350),
        ("Premium", 6000, 1600, 9, 800, 800),
    ]:
        vehicle = p.transport in ("Private car", "Motorcycle")
        seats = (
            math.ceil(n / (4 if p.transport == "Private car" else 2)) if vehicle else n
        )
        costs = dict(
            transport=seats
            * max(300, math.ceil(separation * rate * (5 if vehicle else 1))),
            local_transport=n * d * local,
            hotel=math.ceil(n / 2) * (d - 1) * room,
            food=n * d * meal,
            activities=n * d * fun,
            miscellaneous=n * d * 100,
        )
        costs["emergency"] = (sum(costs.values()) + 9) // 10
        cost = sum(costs.values())
        result.append(
            dict(
                name=label,
                total=cost,
                remaining=total - cost,
                per_person=math.ceil(cost / n),
                per_day=math.ceil(cost / d),
                breakdown=costs,
            )
        )
    return result


class Activity(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    locked: bool = False


class Day(BaseModel):
    date: date
    activities: list[Activity] = Field(max_length=18)


class Item(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    done: bool = False


Name = Annotated[str, Field(min_length=1, max_length=70)]


class Expense(BaseModel):
    title: Name
    amount: int = Field(gt=0, le=10**10, strict=True)
    paid_by: Name
    shared: list[Name] = Field(min_length=1, max_length=80)
    split: Literal["Equal", "Amount", "Percentage"] = "Equal"
    weights: list[Annotated[int, Field(ge=0, le=10**10, strict=True)]] = []
    category: Name
    date: date
    notes: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def validate_split(self):
        if len(set(self.shared)) != len(self.shared):
            raise ValueError("Duplicate participant")
        if self.split != "Equal" and (
            len(self.weights) != len(self.shared)
            or sum(self.weights) != (self.amount if self.split == "Amount" else 10000)
        ):
            raise ValueError("Incorrect split total")
        return self

    def shares(self):
        weights = self.weights if self.split != "Equal" else [1] * len(self.shared)
        values = [divmod(self.amount * w, sum(weights)) for w in weights]
        parts = [x[0] for x in values]
        for i in sorted(range(len(parts)), key=lambda i: -values[i][1])[
            : self.amount - sum(parts)
        ]:
            parts[i] += 1
        return dict(zip(self.shared, parts))


def settlements(expenses):
    balances = {}
    for e in expenses:
        balances[e.paid_by] = balances.get(e.paid_by, 0) + e.amount
        for who, amount in e.shares().items():
            balances[who] = balances.get(who, 0) - amount
    debt = [[k, -v] for k, v in balances.items() if v < 0]
    credit = [[k, v] for k, v in balances.items() if v > 0]
    payments = []
    while debt and credit:
        a, b = debt[-1], credit[-1]
        value = min(a[1], b[1])
        payments.append(dict(payer=a[0], recipient=b[0], amount=value))
        a[1] -= value
        b[1] -= value
        if not a[1]:
            debt.pop()
        if not b[1]:
            credit.pop()
    return payments


class Road(BaseModel):
    origin: str
    destination: str
    mode: Literal["car", "walk", "motorcycle"]
    km: float = Field(ge=0, le=10000)
    minutes: int = Field(ge=0, le=100000)
    line: str = Field(pattern=r"^[?-~]{2,30000}$")
    retrieved: date


class MapData(BaseModel):
    pins: list[Annotated[str, Field(pattern=r"^(area|node)-[0-9]{1,14}$")]] = Field(
        default_factory=list, max_length=80
    )
    notes: str = Field(default="", max_length=3000)
    roads: list[Road] = Field(default_factory=list, max_length=6)

    @model_validator(mode="after")
    def unique(self):
        if len(set(self.pins)) != len(self.pins):
            raise ValueError("Duplicate place")
        if any(k not in pois for k in self.pins):
            raise ValueError("Unknown map pin")
        if len({r.mode for r in self.roads}) > 1:
            raise ValueError("Mixed routing profiles")
        return self


class Trip(BaseModel):
    atlas: MapData = Field(default_factory=MapData)
    request: RequestPlan
    itinerary: list[Day] = Field(max_length=30)
    packing: list[Item] = Field(max_length=150)
    expenses: list[Expense] = Field(default_factory=list, max_length=500)
    tier: int = Field(ge=0, le=2)
    generated_at: str = Field(max_length=50)
    mode: Literal["Demo", "Gemini"]

    @model_validator(mode="after")
    def check_dates(self):
        stops = [self.request.origin, *self.request.destinations, self.request.origin]
        if self.atlas.roads and [
            (r.origin, r.destination) for r in self.atlas.roads
        ] != list(zip(stops, stops[1:])):
            raise ValueError("Saved route does not match stops")
        if not self.request.destinations or [d.date for d in self.itinerary] != [
            self.request.start + timedelta(days=i) for i in range(self.request.days)
        ]:
            raise ValueError("Invalid itinerary dates")
        return self

    def report(self):
        return dict(
            **self.model_dump(mode="json"),
            budgets=budgets(
                self.request, [by_id[k] for k in self.request.destinations]
            ),
            settlements=settlements(self.expenses),
        )
