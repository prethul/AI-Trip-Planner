import json
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
from conftest import b, p

from app import providers, storage


def test_login_bonus_and_ai_charge(c, monkeypatch):
    monkeypatch.setattr(providers.cfg, "supabase_url", "https://test.invalid")
    monkeypatch.setattr(providers.cfg, "supabase_anon_key", "public")
    monkeypatch.setattr(providers.cfg, "gemini_api_key", "test")
    account = httpx.Response(200, json={"id": str(uuid4())})
    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(return_value=account))
    monkeypatch.setattr(providers, "research", AsyncMock(return_value=None))
    monkeypatch.setattr(
        providers,
        "generate",
        AsyncMock(return_value=providers.Suggestion(order=[[0], [], []])),
    )
    first = {"Authorization": "Bearer signed-in"}
    again = {"Authorization": "Bearer refreshed"}
    assert c.get("coins", headers=first).json() == dict(
        balance=500, price=100, welcome=500, simulated=False
    )
    response = c.post("trips/generate", headers=first, json=p).json()
    assert response["mode"] == "Gemini"
    assert response["wallet"]["balance"] == 400
    assert c.get("coins", headers=again).json()["balance"] == 400
    assert c.get("coins", headers=b).json()["balance"] == 500
    assert c.get("coins", headers={"Authorization": ""}).status_code == 401


def test_limit_and_idempotent_retry(c):
    key = {"Idempotency-Key": str(uuid4())}
    assert c.get("coins").json()["simulated"] is True
    for expected in [400, 300, 200, 100]:
        assert c.post("trips/generate", json=p).json()["wallet"]["balance"] == expected
    stream = c.post("ai/generations", headers=key, json=p)
    last = json.loads(stream.text.strip().splitlines()[-1][6:])["trip"]
    assert last["wallet"]["balance"] == 0
    retry = c.post("trips/generate", headers=key, json=p)
    assert retry.json()["id"] == last["id"]
    assert len(c.get("trips").json()) == 5
    assert (
        c.post("trips/generate", headers=key, json={**p, "budget": 800}).status_code
        == 409
    )
    for path in ["trips/generate", "ai/generations"]:
        assert c.post(path, json=p).status_code == 402
    assert c.delete("trips/" + last["id"]).status_code == 200
    assert c.post("trips/generate", headers=key, json=p).status_code == 410
    assert c.get("coins").json()["balance"] == 0


def test_rollback(c, monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(
            storage, "create", AsyncMock(side_effect=RuntimeError("write failed"))
        )
        assert '"error"' in c.post("ai/generations", json=p).text
    assert c.get("coins").json()["balance"] == 500
    assert c.get("trips").json() == []
    monkeypatch.setattr(providers, "research", AsyncMock(side_effect=TimeoutError()))
    assert c.post("trips/generate", json=p).status_code == 503
    assert c.get("coins").json()["balance"] == 500
