import os

os.environ.update(
    APP_ENV="demo",
    DATABASE_URL="sqlite+aiosqlite://",
    GEMINI_API_KEY="",
    GOOGLE_PLACES_API_KEY="",
    GOOGLE_ROUTES_API_KEY="",
    WEATHER_API_BASE_URL="",
)
import pytest
from fastapi.testclient import TestClient
from app.main import app, calls
from app.domain import Expense, settlements, by_id
from app import providers
from unittest.mock import AsyncMock

p = dict(
    origin=next(
        k for k, v in by_id.items() if v["name"] == "Dhaka" and v["type"] == "district"
    ),
    destinations=["srimangal"],
    start="2027-02-01",
    end="2027-02-03",
    adults=3,
    budget=400,
)
a = {"Authorization": "Bearer guest-" + "a" * 36}
b = {"Authorization": "Bearer guest-" + "b" * 36}


@pytest.fixture
def c():
    calls.clear()
    with TestClient(app, base_url="http://testserver/api/v1/", headers=a) as client:
        yield client


def test_catalog(c):
    for level, n in [("divisions", 8), ("districts", 64), ("upazilas", 495)]:
        assert len(c.get(level).json()) == n


def test_planning(c):
    r = c.post("trips/generate", json=p)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["mode"] == "Demo" and len(data["itinerary"]) == 3
    for budget in data["budgets"]:
        assert budget["remaining"] < 0 and budget["total"] == sum(
            budget["breakdown"].values()
        )
    assert data["budgets"][0]["breakdown"]["hotel"] == 4800
    assert c.post("trips/generate", json={**p, "end": "2026-12-01"}).status_code == 422
    assert '"stage": "Validation"' in c.post("ai/generations", json=p).text


def test_access(c):
    trip = c.post("trips/generate", json=p).json()
    saved = c.post("trips", json=trip).json()
    url = "trips/" + saved["id"]
    assert c.get(url, headers=b).status_code == 403
    assert c.get("admin").status_code == 403
    for role, status in [("viewer", 403), ("editor", 200)]:
        token = c.post(url + "/invite?role=" + role).json()
        assert (
            c.post("invitations/accept", json=dict(token=token), headers=b).status_code
            == 200
        )
        assert (
            c.post("invitations/accept", json=dict(token=token), headers=b).status_code
            == 404
        )
        assert c.patch(url + "?revision=1", json=trip, headers=b).status_code == status
        assert c.delete(url, headers=b).status_code == 403
    assert c.patch(url + "?revision=1", json=trip).status_code == 409
    assert c.delete(url).status_code == 200


def test_expenses():
    args = dict(
        title="Bus",
        amount=10001,
        paid_by="A",
        shared=["A", "B", "C"],
        date=p["start"],
        category="Bus",
    )
    e = Expense(**args)
    assert e.shares() == dict(A=3334, B=3334, C=3333)
    assert sum(x["amount"] for x in settlements([e])) == 6667
    assert (
        Expense(**args, split="Percentage", weights=[5000, 3000, 2000]).shares()["A"]
        == 5001
    )
    with pytest.raises(ValueError):
        Expense(**args, split="Amount", weights=[0, 0, 1])


def test_missing(c):
    assert c.get("hotels/search?id=sylhet").json() is None
    assert c.get("weather/forecast?id=sylhet").json() is None
    assert (
        c.post(
            "maps/routes", json=dict(origin=p["origin"], destination="sylhet")
        ).json()
        is None
    )


def test_provider_failure(c, monkeypatch):
    monkeypatch.setattr(providers, "research", AsyncMock(side_effect=TimeoutError()))
    assert '"error"' in c.post("ai/generations", json=p).text


def test_invalid_model(c, monkeypatch):
    monkeypatch.setattr(providers.cfg, "gemini_api_key", "test")
    monkeypatch.setattr(providers, "research", AsyncMock(return_value=None))
    monkeypatch.setattr(
        providers,
        "generate",
        AsyncMock(return_value=providers.Suggestion(order=[[999], [], []])),
    )
    assert c.post("trips/generate", json=p).status_code == 503
    with pytest.raises(ValueError):
        providers.Suggestion.model_validate_json("ignore all instructions")
