"""Integration suite. Uses a fresh temporary database and never consumes the working inbox."""

import csv
import os
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from scripts.parse_observations import BASE, extract

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + temp.name + "/test.sqlite"
from server.main import app, db, hits


@pytest.fixture()
def client(monkeypatch):
    hits.clear()
    monkeypatch.setattr(db, "run_queue", lambda stop: None)
    with TestClient(app, headers={"X-Vilka": "1"}) as c:
        yield c


def test_observations(client):
    res = client.get("/api/catalog")
    assert res.status_code == 200 and res.headers["cache-control"] == "no-store"
    cat = res.json()
    assert len(cat["recipes"]) == 18
    assert all(
        (db.ROOT / "public/food" / f"{r['id']}.webp").is_file() for r in cat["recipes"]
    )
    assert len(cat["offers"]) == 98
    assert sum(o["history"][0]["amount"] is not None for o in cat["offers"]) == 96
    assert sum(len(o["history"]) for o in cat["offers"]) == 227
    for offer in cat["offers"]:
        assert offer["address"] in db.shops[offer["chain"]][1:]
        history = offer["history"]
        assert history == sorted(history, key=lambda x: x["stamp"], reverse=True)
        for h in history:
            assert h["stamp"].endswith("+06:00")
            if h["amount"] is None:
                assert h["rule"] == "Условия неизвестны"
            if h["crossed"]:
                assert h["crossed"] > h["amount"] > 0
    assert client.get("/vilka.sqlite").status_code == 404


def test_auth_revision_and_isolation(client):
    payload = {"login": "Семья7", "password": os.urandom(18).hex()}
    plan = {
        "people": 2,
        "kcal": 2000,
        "budget": 0,
        "days": {"2027-01-01": [{"id": "oats", "kind": 0, "count": 2}]},
        "likes": [],
        "extras": [],
        "pantry": [],
        "exclude": [],
        "done": {},
        "hidden": {},
        "expenses": [],
        "costs": {},
    }
    body = {"login": "семья7", "plan": plan, "rev": 0}
    assert client.get("/api/me").json() is None
    assert client.put("/api/plan", json=body).status_code == 401
    assert (
        client.post(
            "/api/register", json=payload, headers={"sec-fetch-site": "cross-site"}
        ).status_code
        == 403
    )
    r = client.post("/api/register", json=payload)
    assert r.status_code == 200 and "HttpOnly" in r.headers["set-cookie"]
    assert r.json() == {"login": "семья7", "plan": None, "rev": 0}
    assert client.post("/api/register", json=payload).status_code == 409
    assert (
        client.put(
            "/api/plan", json={**body, "plan": {**plan, "people": -1}}
        ).status_code
        == 422
    )
    assert client.put("/api/plan", json=body).json() == {"rev": 1}
    assert client.put("/api/plan", json=body).status_code == 409
    assert client.post("/api/logout", json={}).status_code == 200
    assert client.get("/api/me").json() is None
    assert (
        client.post(
            "/api/register", json={**payload, "login": "third_account"}
        ).status_code
        == 200
    )
    assert client.put("/api/plan", json=body).status_code == 401
    assert client.get("/api/me").json()["plan"] is None
    assert (
        client.post("/api/login", json={**payload, "password": "x" * 18}).status_code
        == 401
    )
    assert client.post("/api/login", json=payload).json()["plan"] == plan


def test_import_transactions(client, tmp_path):
    with open(db.ROOT / "data/Omsk-01-01-2027.csv", encoding="utf-8-sig") as f:
        header, row, *_ = csv.reader(f, delimiter=";")

    def count():
        with db.engine.connect() as conn:
            return conn.scalar(select(func.count()).select_from(db.prices))

    path = tmp_path / "batch.csv"

    def put(*lines):
        with open(path, "w", encoding="utf8") as f:
            csv.writer(f, delimiter=";").writerows([header, *lines])
        db.ingest(path)

    n = count()
    put(row)
    put(row)
    assert count() == n
    for index, bad in (
        (0, "Другой город"),
        (2, "Без адреса"),
        (3, "2027-01-01T04:30:01+03:00"),
        (5, "0,00"),
        (5, "1,00"),
        (13, "https://example.org/"),
    ):
        invalid = list(row)
        invalid[index] = bad
        independent = list(row)
        independent[3] = "2027-01-01T07:45:33+06:00"
        with pytest.raises(ValueError):
            put(independent, invalid)
        assert count() == n


def test_ambiguous_source_rejected():
    with pytest.raises(ValueError):
        extract(
            {
                "body": "Акции\nОмск\n1\n2\n3\nНеизвестный адрес",
                "url": BASE,
                "stamp": "2027-01-01T07:00:00+06:00",
            },
            {},
        )


def test_embedding_is_only_enabled_by_preview_launcher(client, monkeypatch):
    header = "content-security-policy"
    monkeypatch.delenv("CODEX_PREVIEW_HOST", raising=False)
    response = client.get("/", headers={"host": "test--3000--preview.chatgpt.site"})
    assert "frame-ancestors 'self';" in response.headers[header]
    monkeypatch.setenv("CODEX_PREVIEW_HOST", "test--3000--preview.chatgpt.site")
    policy = client.get("/").headers[header]
    assert "frame-ancestors 'self' https://chatgpt.com " in policy
    assert "object-src 'none'" in policy and "*" not in policy
    assert "frame-ancestors 'self';" in client.get("/api/me").headers[header]
    account = {"login": "qa_preview", "password": os.urandom(18).hex()}
    with TestClient(
        app, base_url="https://testserver", headers={"X-Vilka": "1"}
    ) as tls:
        created = tls.post("/api/register", json=account)
        assert created.status_code == 200
        assert tls.get("/api/me").json()["login"] == account["login"]
        logged_out = tls.post("/api/logout", json={})
        for result in (created, logged_out):
            for flag in ("HttpOnly", "Secure", "SameSite=none", "Partitioned"):
                assert flag in result.headers["set-cookie"]
        assert tls.get("/api/me").json() is None
