import hashlib
import json
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import delete, insert, select, update
from sqlalchemy.exc import IntegrityError

from . import db
from .db import ROOT, engine, sessions, users


@asynccontextmanager
async def lifespan(app):
    db.init()
    stop = threading.Event()
    worker = threading.Thread(target=db.run_queue, args=(stop,), daemon=True)
    worker.start()
    yield
    stop.set()
    worker.join(3)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
ph = PasswordHasher(time_cost=3, memory_cost=32768, parallelism=2)
dummy = ph.hash(secrets.token_hex(24))
hits = defaultdict(deque)
lock = threading.Lock()


def cloud_preview():
    # Opt in at launch. Never grant embedding based on an incoming Host/Referer.
    return os.environ.get("CODEX_PREVIEW_HOST", "").endswith("--preview.chatgpt.site")


def session_cookie(res: Response, req: Request, token: str | None):
    preview = cloud_preview()
    secure = (
        preview
        or req.url.hostname not in ["localhost", "127.0.0.1", "testserver"]
        or req.url.scheme == "https"
    )
    res.set_cookie(
        "vilka_sid",
        token or "",
        max_age=14 * 86400 if token else 0,
        secure=secure,
        httponly=True,
        samesite="none" if preview else "lax",
    )
    if preview:
        # Python 3.12 does not support the partitioned= cookie argument yet.
        res.headers["set-cookie"] += "; Partitioned"


def check_limit(key, max_count):
    now = time.monotonic()
    with lock:
        if len(hits) > 5000:
            for k in list(hits):
                if not hits[k] or hits[k][-1] < now - 60:
                    del hits[k]
        queue = hits[key]
        while queue and queue[0] <= now - 60:
            queue.popleft()
        if len(queue) >= max_count:
            return False
        queue.append(now)
        return True


@app.middleware("http")
async def guard(req: Request, call_next):
    path = req.url.path
    if path.startswith("/api/"):
        ip = req.client.host if req.client else "unknown"
        auth = path in ("/api/register", "/api/login")
        if not check_limit((ip, auth), 12 if auth else 240):
            return JSONResponse(
                {"detail": "Слишком много запросов. Подождите минуту."}, 429
            )
        if req.method not in ("GET", "HEAD"):
            if req.headers.get("x-vilka") != "1" or req.headers.get(
                "sec-fetch-site", "same-origin"
            ) not in ("same-origin", "none"):
                return JSONResponse({"detail": "Запрос отклонён"}, 403)
            length = req.headers.get("content-length", "")
            if not length.isdecimal() or int(length) > 500000:
                return JSONResponse({"detail": "Слишком много данных"}, 413)
    response = await call_next(req)
    parents = "'self'"
    if cloud_preview() and not path.startswith("/api/"):
        parents += (
            " https://chatgpt.com https://chat.openai.com https://codex.openai.com app:"
        )
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        f"frame-ancestors {parents}; object-src 'none'; base-uri 'none'; form-action 'self'"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = (
        "no-store" if path.startswith("/api/") else "no-cache"
    )
    return response


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Auth(Strict):
    login: str = Field(
        min_length=3, max_length=48, pattern=r"^[A-Za-zА-Яа-яЁё0-9._@-]+$"
    )
    password: str = Field(min_length=10, max_length=128)


Short = Annotated[str, StringConstraints(min_length=1, max_length=180)]


class Ingredient(Strict):
    name: Short
    q: float = Field(gt=0, le=1e6)
    u: Literal["г", "мл", "шт", "уп"]
    product: str = ""


class Meal(Strict):
    id: Short
    kind: int = Field(ge=0, le=3)
    count: int = Field(ge=0, le=20)


class Expense(Strict):
    name: Short
    cost: int = Field(gt=0, le=100000000)
    day: date


class Plan(Strict):
    people: int = Field(ge=1, le=20)
    kcal: int = Field(ge=800, le=6000)
    budget: int = Field(ge=0, le=1000000)
    exclude: list[Short] = Field(max_length=100)
    likes: list[Short] = Field(max_length=200)
    days: dict[date, list[Meal]] = Field(max_length=400)
    extras: list[Ingredient] = Field(max_length=300)
    pantry: list[Ingredient] = Field(max_length=300)
    done: dict[Short, float] = Field(max_length=1000)
    hidden: dict[Short, float] = Field(max_length=1000)
    costs: dict[Short, int] = Field(max_length=1000)
    expenses: list[Expense] = Field(max_length=1000)

    @model_validator(mode="after")
    def bounds(self):
        names = {r["id"] for r in db.catalog["recipes"]}
        if any(
            len(ms) > 8 or any(m.id not in names for m in ms)
            for ms in self.days.values()
        ):
            raise ValueError("Меню")
        if any(
            v < 0 or v > 1e9
            for d in [self.done, self.hidden, self.costs]
            for v in d.values()
        ):
            raise ValueError("Количество")
        return self


class Save(Strict):
    login: Short
    rev: int
    plan: Plan


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current(req, conn):
    return (
        conn.execute(
            select(users)
            .join(sessions)
            .where(
                sessions.c.digest == digest(req.cookies.get("vilka_sid", "")),
                sessions.c.expires > time.time(),
            )
        )
        .mappings()
        .first()
    )


def info(row):
    if not row:
        return None
    return {
        "login": row["login"],
        "rev": row["rev"],
        "plan": json.loads(row["plan"]) if row["plan"] else None,
    }


@app.get("/api/me")
def me(req: Request):
    with engine.connect() as conn:
        return info(current(req, conn))


@app.post("/api/register")
@app.post("/api/login")
def authenticate(auth: Auth, req: Request, res: Response):
    login = auth.login.lower()
    with engine.begin() as conn:
        if req.url.path.endswith("register"):
            try:
                conn.execute(
                    insert(users).values(login=login, password=ph.hash(auth.password))
                )
            except IntegrityError:
                raise HTTPException(409, "Логин занят")
        row = (
            conn.execute(select(users).where(users.c.login == login)).mappings().first()
        )
        if req.url.path.endswith("login"):
            try:
                ph.verify(row["password"] if row else dummy, auth.password)
            except VerifyMismatchError:
                raise HTTPException(401, "Проверьте логин и пароль")
        token = secrets.token_urlsafe(32)
        conn.execute(
            delete(sessions).where(
                (sessions.c.expires < time.time())
                | (sessions.c.digest == digest(req.cookies.get("vilka_sid", "")))
            )
        )
        conn.execute(
            insert(sessions).values(
                digest=digest(token),
                user_id=row["id"],
                expires=int(time.time()) + 14 * 86400,
            )
        )
    session_cookie(res, req, token)
    return info(row)


@app.post("/api/logout")
def logout(req: Request, res: Response):
    with engine.begin() as conn:
        conn.execute(
            delete(sessions).where(
                sessions.c.digest == digest(req.cookies.get("vilka_sid", ""))
            )
        )
    session_cookie(res, req, None)
    return {"ok": True}


@app.put("/api/plan")
def save(payload: Save, req: Request):
    with engine.begin() as conn:
        row = current(req, conn)
        if not row or row["login"] != payload.login:
            raise HTTPException(401, "Сессия изменилась. Войдите заново")
        changed = conn.execute(
            update(users)
            .where(users.c.id == row["id"], users.c.rev == payload.rev)
            .values(rev=payload.rev + 1, plan=payload.plan.model_dump_json())
        )
        if changed.rowcount != 1:
            raise HTTPException(409, "Открыта другая версия. Обновите страницу.")
    return {"rev": payload.rev + 1}


@app.get("/api/catalog")
def catalog():
    return db.catalog


if (ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "dist", html=True))
