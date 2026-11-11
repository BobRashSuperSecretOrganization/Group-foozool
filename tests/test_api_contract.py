"""Small contract checks for the public FastAPI boundary."""

from fastapi.testclient import TestClient
import json
import sys
from types import SimpleNamespace
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).parents[1]))
from api import app as app_module
from api.app import app


client = TestClient(app)


def test_health_and_metadata_are_typed():
    assert client.get("/health").json() == {"status": "ok"}
    response = client.get("/api/metadata")
    assert response.status_code == 200
    body = response.json()
    assert {"dataset_version", "generated_at", "analysis_version", "public_mode"} <= body.keys()
    assert "row_counts" in body and "attribution" in body


def test_public_list_contract_and_bounds():
    response = client.get("/api/tracks?limit=1")
    assert response.status_code == 200
    assert {"items", "total", "limit", "offset", "has_more", "dataset_version"} <= response.json().keys()
    assert client.get("/api/tracks?limit=101").status_code == 422
    assert client.get("/api/graph?top=201").status_code == 422
    assert client.get("/api/tracks?q=%3Cscript%3E").status_code == 422


def test_people_detail_accepts_public_id_only():
    listing = client.get("/api/people?limit=1")
    public_id = listing.json()["items"][0]["id"]
    assert client.get(f"/api/people/{public_id}").status_code == 200
    assert client.get(f"/api/profiles/{public_id}").status_code == 200
    assert client.get("/api/people/user-private-account").status_code == 404
    assert client.get("/api/profiles/user-private-account").status_code == 404


def test_public_people_use_fixture_display_name_without_account_id(monkeypatch):
    account_id = "fixture-account-42"
    fixture = SimpleNamespace(
        accounts=pd.DataFrame([{
            "id": account_id, "display_name": "Ada Example", "n_posts": 1,
            "n_reactions_given": 0,
        }]),
        posts=pd.DataFrame([{"account_id": account_id, "n_reactions": 0}]),
    )
    monkeypatch.setattr(app_module, "frames", lambda: fixture)
    response = client.get("/api/people?limit=1")
    assert response.status_code == 200
    body = response.json()["items"][0]
    assert body["display_name"] == "Ada Example"
    assert account_id not in json.dumps(response.json())

    monkeypatch.setattr(app_module.taste, "person_summary", lambda *_: {
        "posts": 1, "reactions": 0, "genres_posted": {}, "genres_liked": {},
        "languages_posted": {}, "decades_posted": {}, "top_artists_posted": {},
        "top_artists_liked": {}, "median_popularity": None, "emoji": {}, "hours": {},
    })
    detail = client.get("/api/people/listener-001")
    assert detail.status_code == 200
    assert detail.json()["display_name"] == "Ada Example"
    assert account_id not in json.dumps(detail.json())


def test_quality_never_returns_review_rows():
    body = client.get("/api/data-quality?kind=bad").json()
    assert body["review_queue"] == []


def test_high_value_analytics_are_stable_and_json_safe():
    endpoints = {
        "/api/consensus": "tracks",
        "/api/taste-evolution": "monthly",
        "/api/lifecycle": "tracks",
        "/api/influence": "listeners",
        "/api/collaborations": "edges",
        "/api/diversity": "monthly",
    }
    for path, key in endpoints.items():
        response = client.get(path)
        assert response.status_code == 200, (path, response.text)
        body = response.json()
        assert {"dataset_version", "generated_at", "analysis_version", "limitations", "data"} <= body.keys()
        assert isinstance(body["limitations"], list)
        assert isinstance(body["data"][key], list)
        # TestClient has already JSON-decoded the response; this catches NaN/non-JSON values.
        json.dumps(body, allow_nan=False)


def test_high_value_analytics_keep_existing_bounds():
    assert client.get("/api/consensus?limit=201").status_code == 422
    assert client.get("/api/lifecycle?limit=0").status_code == 422
    assert client.get("/api/influence?limit=201").status_code == 422
    assert client.get("/api/collaborations?limit=201").status_code == 422
