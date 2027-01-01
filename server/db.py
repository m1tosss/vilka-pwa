"""Persistent catalog, append-only observation log and account data."""

import csv
import hashlib
import json
import logging
import os
import re
import threading
import time
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import (
    BigInteger,
    ForeignKey,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    create_engine,
    event,
    insert,
    select,
)
from sqlalchemy import Column as C
from sqlalchemy import Integer as Int
from sqlalchemy.exc import SQLAlchemyError

logger = logging.getLogger(__name__)

ROOT = Path(__file__).absolute().parent.parent
engine = create_engine(
    os.getenv("DATABASE_URL", f"sqlite:///{ROOT}/vilka.sqlite"), pool_pre_ping=True
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def pragmas(db, _):
        db.execute("pragma foreign_keys=ON")
        db.execute("pragma journal_mode=WAL")
        db.execute("pragma busy_timeout=10000")


meta = MetaData()
users = Table(
    "account",
    meta,
    C("id", Int, primary_key=True),
    C("login", String(64), unique=True, nullable=False),
    C("password", Text, nullable=False),
    C("rev", Int, default=0),
    C("plan", Text),
)
sessions = Table(
    "session",
    meta,
    C("digest", String(64), primary_key=True),
    C("user_id", ForeignKey("account.id", ondelete="CASCADE"), index=True),
    C("expires", BigInteger, index=True),
)
recipes = Table(
    "recipe", meta, C("code", String(20), primary_key=True), C("body", Text)
)
products = Table(
    "product",
    meta,
    C("code", String(64), primary_key=True),
    C("name", Text),
    C("chain", String(40)),
    C("sku", String(50)),
)
prices = Table(
    "observation",
    meta,
    C("id", Int, primary_key=True),
    C("product", ForeignKey("product.code")),
    C("address", String(128)),
    C("stamp", String(32), index=True),
    C("amount", Int),
    C("crossed", Int),
    C("percent", Int),
    C("rule", Text),
    C("url", Text),
    UniqueConstraint("product", "address", "stamp"),
)
batches = Table(
    "import_batch",
    meta,
    C("digest", String(64), primary_key=True),
    C("filename", Text),
    C("finished", BigInteger),
)
shops = {
    "Магнит": ("magnit.ru", "ул. Ленина, 30", "б-р Архитекторов, 10"),
    "Ярче!": ("xn--80akiai2b0bl4e.xn--p1ai", "ул. Лермонтова, 136", "ул. Блусевич, 22"),
}


def cents(v):
    if not v:
        return None
    if not re.fullmatch(r"\d{1,6},\d{2}", v):
        raise ValueError("Некорректная цена")
    n = int(Decimal(v.replace(",", ".")) * 100)
    if n < 1:
        raise ValueError("Нулевая цена")
    return n


def ingest(file):
    # Only the operator can place a verified file in this queue. Never ingest links remotely.
    if file.stat().st_size > 8_000_000:
        raise ValueError("Размер выгрузки")
    raw = file.read_bytes()
    dg = hashlib.sha256(raw).hexdigest()
    with engine.begin() as db:
        if db.execute(select(batches).where(batches.c.digest == dg)).first():
            return
        docs = csv.reader(raw.decode("utf-8-sig").splitlines(), delimiter=";")
        if next(docs)[:3] != ["Город", "Сеть", "Адрес"]:
            raise ValueError("Схема")
        for line in docs:
            (
                city,
                chain,
                addr,
                stamp,
                title,
                amount,
                old,
                diff,
                percent,
                rule,
                _stock,
                status,
                _src,
                url,
                sku,
                _,
            ) = line
            link = urlparse(url)
            if (
                city != "Омск"
                or chain not in shops
                or addr not in shops[chain][1:]
                or link.scheme != "https"
                or link.netloc != shops[chain][0]
            ):
                raise ValueError("Несовпадение города, магазина или домена")
            if chain == "Ярче!" and not re.fullmatch(r"/omsk(?:/.*)?", link.path):
                raise ValueError("Регион")
            if chain == "Магнит" and (
                not sku.isdigit() or not link.path.startswith("/product/" + sku + "-")
            ):
                raise ValueError("Артикул")
            dt = datetime.fromisoformat(stamp)
            if not stamp.endswith("+06:00") or dt.timestamp() > time.time() + 300:
                raise ValueError("Время проверки")
            stamp = dt.isoformat(timespec="seconds")
            amount, old = cents(amount), cents(old)
            if (not amount and not status.startswith("Нет данных")) or (
                amount and status != "Цена на витрине"
            ):
                raise ValueError("Статус")
            if not old and (diff or percent):
                raise ValueError("Нет зачёркнутой цены")
            if old and (
                not amount
                or old <= amount
                or old - amount != cents(diff)
                or not 0 <= int(percent) <= 100
                or abs(100 * (old - amount) / old - int(percent)) > 1
            ):
                raise ValueError("Скидка")
            if not title or len(title) > 180 or not rule:
                raise ValueError("Нет условий или товара")
            code = hashlib.sha256((chain + "|" + (sku or title)).encode()).hexdigest()[
                :20
            ]
            name = db.scalar(select(products.c.name).where(products.c.code == code))
            if not name:
                db.execute(
                    insert(products).values(code=code, name=title, chain=chain, sku=sku)
                )
            elif name != title:
                raise ValueError("Нужно проверить изменение товара")
            obs = {
                "product": code,
                "address": addr,
                "stamp": stamp,
                "amount": amount,
                "crossed": old,
                "percent": int(percent) if percent else None,
                "rule": rule,
                "url": url,
            }
            prev = (
                db.execute(
                    select(prices).filter_by(product=code, address=addr, stamp=stamp)
                )
                .mappings()
                .first()
            )
            if not prev:
                db.execute(insert(prices).values(**obs))
            elif any(prev[k] != v for k, v in obs.items()):
                raise ValueError("Конфликт данных, история сохранена")
        db.execute(
            insert(batches).values(
                digest=dg, filename=file.name, finished=int(time.time())
            )
        )
    refresh()


def init():
    meta.create_all(engine)
    with engine.begin() as db:
        for line in (ROOT / "data/recipes.txt").read_text().splitlines():
            key, title, minutes, macros, rules, items, *steps = (
                line.split("|")[0:1] + line.split("|")[2:]
            )
            p, f, c = map(int, macros.split(","))
            ing = []
            for item in items.split(";"):
                name, q, u = item.rsplit(" ", 2)
                ing.append({"name": name, "q": int(q), "u": u})
            body = json.dumps(
                {
                    "id": key,
                    "title": title,
                    "minutes": int(minutes),
                    "types": list(map(int, line.split("|")[1].split(","))),
                    "macros": [p, f, c],
                    "kcal": 4 * p + 9 * f + 4 * c,
                    "tags": rules.split(",") if rules else [],
                    "items": ing,
                    "steps": steps,
                },
                ensure_ascii=False,
            )
            if not db.execute(
                recipes.update().where(recipes.c.code == key).values(body=body)
            ).rowcount:
                db.execute(insert(recipes).values(code=key, body=body))
    ingest(ROOT / "data/Omsk-01-01-2027.csv")
    for snapshot in sorted((ROOT / "data").glob("omsk-*.csv")):
        ingest(snapshot)
    refresh()


catalog = {}


def refresh():
    global catalog
    with engine.connect() as db:
        items = {}
        for r in db.execute(
            select(prices, products).join(products).order_by(prices.c.stamp.desc())
        ).mappings():
            k = (r["code"], r["address"])
            item = items.setdefault(
                k,
                {
                    "id": r["code"],
                    "name": r["name"],
                    "sku": r["sku"],
                    "chain": r["chain"],
                    "address": r["address"],
                    "history": [],
                },
            )
            item["history"].append(
                {
                    f: r[f]
                    for f in ("stamp", "amount", "crossed", "percent", "rule", "url")
                }
            )
        ds = [
            json.loads(i)
            for i in db.scalars(select(recipes.c.body).order_by(recipes.c.code))
        ]
        catalog = {"recipes": ds, "offers": list(items.values())}


def run_queue(stop: threading.Event):
    inbox = Path(os.environ.get("VILKA_INBOX", ROOT / "inbox"))
    inbox.mkdir(exist_ok=True)
    retries = {}
    while not stop.wait(30):
        for file in sorted(inbox.glob("*.csv"))[:10]:
            attempts, next_check = retries.get(file, (0, 0))
            if time.monotonic() < next_check:
                continue
            try:
                ingest(file)
                file.rename(file.with_suffix(".done"))
                retries.pop(file, None)
            except (
                OSError,
                ValueError,
                StopIteration,
                csv.Error,
                SQLAlchemyError,
                OverflowError,
            ) as error:
                logger.error(
                    "Пакет цен отклонён или временно недоступен (%s)",
                    type(error).__name__,
                )
                if attempts >= 4:
                    if file.exists():
                        file.rename(file.with_suffix(".rejected"))
                    retries.pop(file, None)
                else:
                    retries[file] = (attempts + 1, time.monotonic() + 30 * 2**attempts)
