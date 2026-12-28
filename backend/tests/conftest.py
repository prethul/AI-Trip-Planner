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

from app.domain import by_id
from app.main import app, calls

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
