"""Recheck the header, source, conditions and exact names of known grocery offers."""

import csv
import json
import re
import sys
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data/Omsk-01-01-2027.csv"
BASE = "https://xn--80akiai2b0bl4e.xn--p1ai/omsk"
ADDRESSES = {
    "Омск г, Лермонтова ул, дом № 136, пом.1П/1": "ул. Лермонтова, 136",
    "Омская область, г Омск, ул Блусевич, д. 22, пом. 1П-2": "ул. Блусевич, 22",
}


def extract(snapshot, known):
    body, url, stamp = (snapshot[k] for k in ("body", "url", "stamp"))
    address = ADDRESSES.get(body.splitlines()[5])
    if (
        not address
        or body.splitlines()[1] != "Омск"
        or url not in (BASE, BASE + "/milk/day/")
    ):
        raise ValueError("Несовпадение Омска, филиала или раздела")
    check = datetime.fromisoformat(stamp)
    if not check.tzinfo:
        raise ValueError("Нет часового пояса")
    viewed = check.astimezone(ZoneInfo("Asia/Omsk")).isoformat(timespec="seconds")
    deals = re.findall(
        r"(\d+\.\d{2})\s+i\s+(\d+\.\d{2})\s+i\s+(?:Нет изображения\s+)?сегодня экономите\s+-(\d+)%\s+([^\n]+)",
        body,
    )
    if not deals or len(deals) != body.count("сегодня экономите"):
        raise ValueError("Формат изменился")
    seen = {}
    for old, v, percent, name in deals:
        name = " ".join(name.split()).rstrip("¶")
        if name not in known:
            continue
        row = known[name].copy()
        diff = Decimal(old) - Decimal(v)
        if diff <= 0 or int(percent) != round(100 * diff / Decimal(old)):
            raise ValueError("Проверка скидки")
        row[2:4] = address, viewed
        row[5:9] = [s.replace(".", ",") for s in [v, old, str(diff), percent]]
        row[12:14] = ("МЕГАакции" if url == BASE else "Молочные продукты"), url
        if name in seen and seen[name] != row:
            raise ValueError("Конфликт")
        seen[name] = row
    if not seen:
        raise ValueError("Не найдены проверенные наименования")
    return list(seen.values())


def convert(snapshots, dest):
    with open(SEED, encoding="utf-8-sig") as f:
        rows = csv.reader(f, delimiter=";")
        header = next(rows)
        known = {r[4]: r for r in rows if r[1] == "Ярче!"}
    data = [r for s in snapshots for r in extract(s, known)]
    tmp = dest.with_suffix(".partial")
    with tmp.open("x", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=";")
        writer.writerow(header)
        writer.writerows(data)
    if dest.exists():
        raise FileExistsError(dest)
    tmp.rename(dest)
    print(dest, len(data))


if __name__ == "__main__":
    source = Path(sys.argv[1])
    convert(json.loads(source.read_text()), source.with_suffix(".csv"))
