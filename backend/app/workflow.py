import asyncio
import json
from datetime import timedelta
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from . import providers as api
from .domain import RequestPlan, Trip, budgets, by_id, recommend, restricted
from .notices import active


class State(TypedDict, total=False):
    replan: int
    plan: RequestPlan
    stops: list
    observations: dict
    held: list[str]
    research: dict | None
    choices: list
    draft: api.Suggestion | None
    report: dict


def resolve(s: State):
    p = s["plan"]
    if not p.destinations:
        p = p.model_copy(update={"destinations": [recommend(p)["id"]]})
    return dict(plan=p, stops=[by_id[k] for k in p.destinations])


async def lookup(s: State):
    d = s["stops"][0]
    results = await asyncio.gather(
        api.weather(d),
        api.route(by_id[s["plan"].origin], d),
        api.search(d, "hotel"),
        api.search(d, "restaurant"),
        api.search(d, "tourist_attraction"),
    )
    held = [stop["id"] for stop in s["stops"] if await active([stop["id"]])]
    return {
        "held": held,
        "observations": dict(
            zip(["weather", "route", "hotels", "restaurants", "attractions"], results)
        ),
    }


async def research(s: State):
    return {"research": await api.research(s["plan"])}


def budget(s: State):
    return {"choices": budgets(s["plan"], s["stops"])}


def options(s, i):
    d = s["stops"][i * len(s["stops"]) // s["plan"].days]
    spots = (
        []
        if d["id"] in restricted or d["id"] in s.get("held", [])
        else d.get("spots", [])
    )
    if i == s.get("replan"):
        spots = spots[1:] + spots[:1]
    return d, spots


async def schedule(s: State):
    p = s["plan"]
    if not api.cfg.gemini_api_key:
        if not api.cfg.demo:
            raise ValueError("Gemini unavailable")
        return {"draft": None}
    payload = dict(
        preferences=p.model_dump(mode="json"),
        budgets=s["choices"],
        days=[(options(s, i)[0]["name"], options(s, i)[1]) for i in range(p.days)],
        research=(s.get("research") or {}).get("summary", "")[:3500],
        weather=(s["observations"]["weather"] or {}).get("data", {}).get("daily"),
        first_road_route=(s["observations"]["route"] or {})
        .get("data", {})
        .get("routes", [])[:1],
    )
    draft = await api.generate(
        "Choose zero to two zero-based attraction indices per day from that day's list only. Avoid repeats and allow transit, weather and rest. Return one list per day. "
        + json.dumps(payload),
        api.Suggestion,
    )
    if not draft or len(draft.order) != p.days:
        raise ValueError("Invalid days")
    return dict(draft=draft)


def verify(s: State):
    p = s["plan"]
    bn = p.language == "bn"

    def t(a, b):
        return b if bn else a

    days = []
    used = set()
    last = None
    for i in range(p.days):
        d, spots = options(s, i)
        name = d["bn" if bn else "name"]
        items = []
        hold = d["id"] in restricted or d["id"] in s.get("held", [])
        if last != name and not hold:
            items.append(t("Travel to ", "যাত্রা · ") + name + " · " + p.transport)
        last = name
        if hold:
            items.append(
                t(
                    "Hold plans until local access and permits are confirmed",
                    "অনুমতি নিশ্চিত না হওয়া পর্যন্ত অপেক্ষা করুন",
                )
            )
        order = (
            s["draft"].order[i]
            if s["draft"]
            else [j for j, x in enumerate(spots) if x not in used][:1]
        )
        if len(order) > 2 or any(j < 0 or j >= len(spots) for j in order):
            raise ValueError("Unknown attraction")
        for j in order:
            if spots[j] not in used:
                items.append(spots[j])
                used.add(spots[j])
        if i == s.get("replan"):
            items.append(t("Flexible indoor break", "ঘরের ভেতরে বিশ্রাম"))
        items.append(t("Meal and rest", "খাবার ও বিশ্রাম") + " · " + p.food)
        if i == p.days - 1:
            items.append(
                t("Return to ", "ফিরুন · ") + by_id[p.origin]["bn" if bn else "name"]
            )
        elif i == 0:
            items.append(t("Confirm lodging", "আবাসন নিশ্চিত করুন") + " · " + p.hotel)
        days.append(
            dict(
                date=p.start + timedelta(days=i),
                activities=[dict(title=x) for x in items],
            )
        )
    tier = (
        0
        if p.style == "Student"
        or p.hotel == "Budget"
        or s["choices"][1]["remaining"] < 0
        else 2
        if p.hotel in ["Premium", "Resort"] and s["choices"][2]["remaining"] >= 0
        else 1
    )
    packing = (
        ["পরিচয়পত্র", "পানি", "চার্জার"]
        if bn
        else ["ID and tickets", "Water bottle", "Phone charger"]
    )
    if any(day["date"].month in range(5, 11) for day in days):
        packing.append(t("Rain jacket", "রেইনকোট"))
    if p.days > 1:
        packing.append(t("Change of clothes", "বাড়তি কাপড়"))
    if p.style in ["Hills", "Adventure", "Nature"]:
        packing.append(t("Walking shoes", "হাঁটার জুতা"))
    report = Trip(
        request=p,
        itinerary=days,
        tier=tier,
        packing=[dict(title=k) for k in packing],
        mode="Gemini" if s["draft"] else "Demo",
        generated_at=api.now(),
    ).report()
    return {"report": report}


graph = StateGraph(State)
prev = START
for name, fn in [
    ("Destinations", resolve),
    ("Weather and local services", lookup),
    ("Travel research", research),
    ("Budget options", budget),
    ("Itinerary", schedule),
    ("Validation", verify),
]:
    graph.add_node(name, fn)
    graph.add_edge(prev, name)
    prev = name
graph.add_edge(prev, END)
planner = graph.compile()
