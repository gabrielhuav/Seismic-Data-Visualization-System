"""Compila los recursos de Pages a partir de la edición SQL de AZCATL."""
import argparse
import csv
import gzip
import hashlib
import json
import math
import unicodedata
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "data"
ABBR = "AGS BC BCS CAMP COAH COL CHIS CHIH CDMX DGO GTO GRO HGO JAL MEX MICH MOR NAY NL OAX PUE QRO QR SLP SIN SON TAB TAMS TLAX VER YUC ZAC"
CODES = {sigla: f"{i:02d}" for i, sigla in enumerate(ABBR.split(), 1)}
CENTRAL = ZoneInfo("America/Mexico_City")
FIXED = timezone(timedelta(hours=-6))


def sql_rows(path):
    with path.open(encoding="utf-8-sig") as stream:
        for line in stream:
            data = line.strip().partition("VALUES ")[2] if line.startswith("INSERT") else line.strip()
            if not data:
                continue
            if not (data.startswith("(") and data[-2:] in (");", "),")):
                raise ValueError(f"Formato inesperado en {path.name}")
            yield next(csv.reader([data[1:-2]], quotechar="'", skipinitialspace=True))


def key(text):
    normalized = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in normalized if not unicodedata.combining(c)).removesuffix(" de arteaga")


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def build_states(sql):
    population = {key(r[2]): r for r in sql_rows(sql / "01-dim_zonas.sql")}
    states = []
    for row in sql_rows(sql / "04-dim_economia.sql"):
        _, code, _, pop, female, male = population[key(row[1])]
        states.append(dict(id=code, name=row[1].removesuffix(" de Arteaga"), pop=int(pop),
                           male=int(male), female=int(female), production=float(row[3]),
                           intermediate=float(row[5]), added=float(row[6])))
    assert len(states) == len({s["id"] for s in states}) == 32
    assert all(s["pop"] == s["male"] + s["female"] for s in states)
    assert sum(s["pop"] for s in states) == 126014024
    dump(OUT / "states.json", sorted(states, key=lambda x: x["id"]))


def build_events(sql):
    dates = {int(r[0]): (r[2], r[1]) for r in sql_rows(sql / "02-dim_tiempo.sql")}
    assert len(dates) == 319592
    for fact in sql_rows(sql / "05-fact_impacto_sismos_imputed.sql"):
        if fact[0] != fact[3]:
            raise ValueError("La clave temporal ya no coincide con el ordinal de evento")
    stats = Counter()
    path = OUT / "events.bin"
    with path.open("wb") as out, gzip.GzipFile(filename="", fileobj=out, mode="wb", mtime=0, compresslevel=7) as gz:
        for pos, r in enumerate(sql_rows(sql / "03-dim_sismos.sql")):
            event_id = int(r[0])
            if pos != event_id:
                raise ValueError("Cambió el orden o falta una clave del catálogo")
            day, clock = dates[event_id]
            stamp = datetime.fromisoformat(day + "T" + clock).replace(tzinfo=timezone.utc)
            zone = CENTRAL if stamp.year >= 1996 else FIXED
            correction = stamp.astimezone(zone).date() < stamp.date()
            utc_day = (stamp.date() + timedelta(days=int(correction))).isoformat()
            mag, lat, lon, depth = map(float, r[1:5])
            assert all(math.isfinite(n) for n in (mag, lat, lon, depth))
            assert -90 <= lat <= 90 and -180 <= lon <= 180
            state = CODES.get(r[5].split(",")[-1].strip().upper(), "")
            stats["events"] += 1
            stats["unresolved"] += int(not state)
            if 14 <= lat <= 33 and -118 <= lon <= -86:
                stats["inRegion"] += 1
                stats["adjusted"] += int(correction)
                stats["monthChanges"] += int(utc_day[:7] != day[:7])
                stats["yearChanges"] += int(utc_day[:4] != day[:4])
            if state == "14" and day[:4] == "2017":
                stats["jalisco2017"] += 1
            item = [event_id, day, utc_day, clock, mag, lat, lon, depth, r[5], state]
            gz.write((json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
    assert stats["events"] == len(dates)
    assert stats["adjusted"] == 74927 and stats["inRegion"] == 315497
    manifest = dict(stats, start=min(dates.values())[0], end=max(dates.values())[0],
                    source="8569667cf4f46fab640dba3f82a7b324ca7efaf7",
                    sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    dump(OUT / "manifest.json", manifest)
    print(manifest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, default=ROOT / "sql")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True, parents=True)
    build_states(args.sql)
    build_events(args.sql)
