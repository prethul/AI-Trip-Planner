from unittest.mock import AsyncMock

import httpx
from conftest import p

from app import providers


def test_replan(c):
    trip = c.post("trips/generate", json=p).json()
    locked = {"title": "Do not replace", "locked": True}
    trip["itinerary"][0]["activities"][0] = locked
    saved = c.post("trips", json=trip).json()
    url = "trips/" + saved["id"] + "/replan?day=0&revision=1"
    result = c.post(url).json()
    assert result["itinerary"][0]["activities"][0] == locked
    assert result["itinerary"][1:] == saved["itinerary"][1:]
    assert result["expenses"] == saved["expenses"]


def test_partner(c, monkeypatch):
    stay = dict(
        check_in="2027-02-01",
        check_out="2027-02-02",
        guests=2,
        rooms=1,
        place_ids=["demo"],
    )
    monkeypatch.setattr(providers.cfg, "hotel_provider_api_key", "")
    assert c.post("hotels/availability", json=stay).json() is None
    monkeypatch.setattr(providers.cfg, "hotel_provider_api_key", "test")
    monkeypatch.setattr(
        providers.cfg, "hotel_provider_base_url", "https://provider.invalid"
    )

    def mock(guests=2, expiry="2100-01-01T00:00:00Z"):
        result = dict(
            provider="DEMO",
            stay={**stay, "guests": guests},
            offers=[
                dict(
                    place_id="demo",
                    currency="BDT",
                    total_poisha=50000,
                    available=True,
                    expires_at=expiry,
                    source_url="https://provider.invalid",
                )
            ],
        )
        response = httpx.Response(
            200, json=result, request=httpx.Request("POST", "https://provider.invalid")
        )
        monkeypatch.setattr(httpx.AsyncClient, "post", AsyncMock(return_value=response))
        return c.post("hotels/availability", json=stay).json()

    assert mock(guests=3) is None
    assert mock(expiry="2001-01-01T00:00:00Z") == {}
    assert mock()["demo"]["total_poisha"] == 50000


def test_google_quota(c, monkeypatch):
    monkeypatch.setattr(providers.cfg, "google_routes_api_key", "test")
    response = httpx.Response(
        429, request=httpx.Request("POST", "https://provider.invalid")
    )
    monkeypatch.setattr(httpx.AsyncClient, "post", AsyncMock(return_value=response))
    assert (
        c.post(
            "maps/routes", json=dict(origin=p["origin"], destination="sylhet")
        ).json()
        is None
    )


def test_admin_session(c, monkeypatch):
    monkeypatch.setattr(providers.cfg, "supabase_url", "https://demo.invalid")
    monkeypatch.setattr(providers.cfg, "supabase_anon_key", "public")
    resp = httpx.Response(
        200,
        json={
            "id": "85a780e5-9da9-442c-9998-df0d459eeaad",
            "app_metadata": {"role": "admin"},
        },
    )
    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(return_value=resp))
    assert c.get("admin", headers={"Authorization": "Bearer test"}).json()["trips"] == 0
    auth = {"Authorization": "Bearer test"}
    notice = dict(
        area="srimangal",
        message="DEMO notice for tests only",
        source_url="https://example.gov.bd/demo",
        expires="2099-01-01",
    )
    assert c.post("admin/advisories", json=notice).status_code == 403
    assert (
        c.post(
            "admin/advisories",
            json={**notice, "source_url": "https://example.org"},
            headers=auth,
        ).status_code
        == 422
    )
    assert c.post("admin/advisories", json=notice, headers=auth).status_code == 200
    published = c.get("travel-advisories?id=srimangal").json()[0]
    assert "Hold plans" in c.post("trips/generate", json=p).text
    assert (
        c.delete("admin/advisories/" + published["id"], headers=auth).status_code == 200
    )
    assert c.get("travel-advisories").json() == []
