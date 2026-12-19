#!/usr/bin/env python3
"""Contraste 1:1 de sismos de AZCATL y del snapshot público de ComCat."""

import argparse
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
import csv
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
import hashlib
import json
import math
from pathlib import Path
import re
from statistics import median
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs" / "laboratorio" / "datos"
REGION = (14.0, 33.0, -118.0, -86.0)
MEXICO_CITY = ZoneInfo("America/Mexico_City")
STANDARD_TIME = timezone(timedelta(hours=-6))
DAYLIGHT_CUTOFF = date(1996, 1, 1)
TIME_PATTERN = re.compile(r"VALUES \((\d+), '([\d:.]+)', '(\d{4}-\d{2}-\d{2})',")
NUMBER = r"(NULL|[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)"
TEXT = r"(NULL|'(?:[^']|'')*')"
EVENT_PATTERN = re.compile(rf"VALUES \((\d+), {NUMBER}, {NUMBER}, {NUMBER}, {NUMBER}, {TEXT}, {TEXT}, {TEXT}\);")


@dataclass(frozen=True, slots=True)
class SsnEvent:
    id: int
    original: datetime
    corrected: datetime
    magnitude: float
    latitude: float
    longitude: float
    location: str


@dataclass(frozen=True, slots=True)
class UsgsEvent:
    id: str
    timestamp: datetime
    magnitude: float
    latitude: float
    longitude: float
    scale: str
    network: str
    location_source: str
    magnitude_source: str
    location: str

    @property
    def supplied_by_ssn(self):
        return any("unm" in value.casefold() for value in (self.network, self.location_source, self.magnitude_source))


def git_blob(path):
    data = path.read_bytes().replace(b"\r\n", b"\n")
    return hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()


def region_contains(latitude, longitude):
    south, north, west, east = REGION
    return south <= latitude <= north and west <= longitude <= east


def corrected_time(day, utc_clock):
    local_zone = MEXICO_CITY if day >= DAYLIGHT_CUTOFF else STANDARD_TIME
    original = datetime.combine(day, utc_clock, timezone.utc)
    for offset in (0, 1, -1):
        option = original + timedelta(days=offset)
        if option.astimezone(local_zone).date() == day:
            return option
    raise ValueError(f"No se pudo reconstruir fecha UTC para {day} {utc_clock}")


def parse_ssn(sql_dir, input_manifest):
    time_file = sql_dir / "02-dim_tiempo.sql"
    event_file = sql_dir / "03-dim_sismos.sql"
    for reference in input_manifest:
        path = sql_dir / reference["name"]
        if git_blob(path) != reference["gitBlob"]:
            raise ValueError(f"{path.name} no coincide con el blob fijado de AZCATL")

    times = {}
    with time_file.open(encoding="utf-8-sig") as handle:
        for line in handle:
            match = TIME_PATTERN.search(line)
            if match:
                raw_id, clock, day = match.groups()
                times[int(raw_id)] = (date.fromisoformat(day), time.fromisoformat(clock))

    events = []
    counts = Counter()
    with event_file.open(encoding="utf-8-sig") as handle:
        for line in handle:
            if not line.startswith("INSERT INTO dim_sismos"):
                continue
            counts["leidos"] += 1
            match = EVENT_PATTERN.search(line)
            if not match:
                raise ValueError(f"INSERT SSN no reconocido: {line[:170]}")
            raw_id, mag, lat, lon, _depth, location, _state, _state_name = match.groups()
            event_id = int(raw_id)
            if event_id not in times or "NULL" in (mag, lat, lon):
                counts["sin_datos"] += 1
                continue
            magnitude, latitude, longitude = map(float, (mag, lat, lon))
            if not region_contains(latitude, longitude):
                counts["fuera_rectangulo"] += 1
                continue
            day, clock = times[event_id]
            original = datetime.combine(day, clock, timezone.utc)
            corrected = corrected_time(day, clock)
            label = "" if location == "NULL" else location[1:-1].replace("''", "'")
            events.append(SsnEvent(event_id, original, corrected, magnitude, latitude, longitude, label))
            counts["fechas_movidas"] += int(original != corrected)
    counts["validos"] = len(events)
    return events, counts


def parse_usgs(snapshot, entries):
    events = []
    seen = set()
    counts = Counter()
    for entry in entries:
        path = snapshot / entry["name"]
        if git_blob(path) != entry["gitBlob"]:
            raise ValueError(f"No coincide el blob de ComCat: {path.name}")
        with path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                counts["leidos"] += 1
                event_id = row["id"]
                if event_id in seen:
                    counts["duplicados"] += 1
                    continue
                seen.add(event_id)
                if row["type"] != "earthquake" or not all(row[k] for k in ("time", "mag", "latitude", "longitude")):
                    counts["no_sismo_o_sin_datos"] += 1
                    continue
                magnitude, latitude, longitude = map(float, (row["mag"], row["latitude"], row["longitude"]))
                if magnitude < 3.5 or not region_contains(latitude, longitude):
                    counts["fuera_rectangulo_o_magnitud"] += 1
                    continue
                timestamp = datetime.fromisoformat(row["time"].replace("Z", "+00:00"))
                events.append(UsgsEvent(event_id, timestamp, magnitude, latitude, longitude, row["magType"], row["net"],
                                        row["locationSource"], row["magSource"], row["place"]))
    counts["validos"] = len(events)
    counts["aporte_unm"] = sum(event.supplied_by_ssn for event in events)
    return events, counts


def distance_km(first, second):
    p1, p2 = map(math.radians, (first.latitude, second.latitude))
    d_lon = math.radians(second.longitude - first.longitude)
    a = math.sin((p2 - p1) / 2)**2 + math.cos(p1) * math.cos(p2) * math.sin(d_lon / 2)**2
    return 6371.0 * 2 * math.asin(min(1.0, math.sqrt(a)))


def prepare_candidates(ssn, usgs, variant, *, time_factor=1.0, radius_factor=1.0, mag_limit=1.0):
    if not all(math.isfinite(x) and x > 0 for x in (time_factor, radius_factor, mag_limit)):
        raise ValueError("Las tolerancias deben ser finitas y positivas")
    timeline = sorted((getattr(s, variant).timestamp(), s.id, s) for s in ssn)
    timestamps = [row[0] for row in timeline]
    candidates = []
    for public_index, public in enumerate(usgs):
        historical = public.timestamp.year < 1964
        window, radius = (120, 250) if historical else (30, 100)
        window *= time_factor
        radius *= radius_factor
        public_seconds = public.timestamp.timestamp()
        first = bisect_left(timestamps, public_seconds - window)
        end = bisect_right(timestamps, public_seconds + window)
        for seconds, ssn_id, national in timeline[first:end]:
            delta_magnitude = public.magnitude - national.magnitude
            if abs(delta_magnitude) > mag_limit:
                continue
            distance = distance_km(national, public)
            if distance > radius:
                continue
            delta_time = public_seconds - seconds
            score = abs(delta_time) / window + distance / radius + abs(delta_magnitude) / mag_limit
            candidates.append((score, public_index, ssn_id, delta_time, distance, delta_magnitude))
    return sorted(candidates)


def choose_pairs(candidates, usgs, exclude_unm):
    used_usgs = set()
    used_ssn = set()
    pairs = []
    for score, public_index, ssn_id, delta_time, distance, delta_mag in candidates:
        if (public_index in used_usgs or ssn_id in used_ssn
                or (exclude_unm and usgs[public_index].supplied_by_ssn)):
            continue
        used_usgs.add(public_index)
        used_ssn.add(ssn_id)
        pairs.append((ssn_id, public_index, delta_time, distance, delta_mag, score))
    return pairs


def iso(instant):
    return instant.isoformat().replace("+00:00", "Z")


def package(ssn, usgs, pairs_by_run, ssn_counts, usgs_counts, manifest):
    used_ssn = {row[0] for pairs in pairs_by_run.values() for row in pairs}
    used_usgs = sorted({row[1] for pairs in pairs_by_run.values() for row in pairs})
    national_events = {event.id: event for event in ssn if event.id in used_ssn}
    public_key = {index: position for position, index in enumerate(used_usgs)}
    thresholds = (4.0, 4.5, 5.0)
    denominators = defaultdict(Counter)
    for event in ssn:
        for threshold in thresholds:
            if event.magnitude >= threshold:
                denominators[str(event.corrected.year)][str(threshold)] += 1
                denominators["todos"][str(threshold)] += 1

    scenarios = {}
    for name, pairs in pairs_by_run.items():
        numerator = defaultdict(Counter)
        rows = []
        distances = []
        for ssn_id, public_index, delta_time, distance, delta_magnitude, score in pairs:
            national = national_events[ssn_id]
            for threshold in thresholds:
                if national.magnitude >= threshold:
                    numerator[str(national.corrected.year)][str(threshold)] += 1
                    numerator["todos"][str(threshold)] += 1
            distances.append(distance)
            rows.append([ssn_id, public_key[public_index], round(delta_time, 3), round(distance, 3),
                         round(delta_magnitude, 3), round(score, 5)])
        scenarios[name] = {"numeradores": numerator, "pares": rows, "mediana_km": round(median(distances), 2) if distances else None}

    return {
        "version": 1,
        "fuentes": {"azcatl": manifest["revisionAzcatl"], "actronix": manifest["revisionActronix"],
                    "bloques_comcat": len(manifest["files"])},
        "periodo": [iso(min(event.corrected for event in ssn)), iso(max(event.corrected for event in ssn))],
        "lectura": {"ssn": ssn_counts, "usgs": usgs_counts},
        "denominadores": denominators,
        "escenarios": scenarios,
        "ssn": {event_id: [iso(s.original), iso(s.corrected), s.magnitude, s.latitude, s.longitude, s.location]
                for event_id, s in national_events.items()},
        "usgs": [[u.id, iso(u.timestamp), u.magnitude, u.latitude, u.longitude, u.scale, u.network,
                  u.location_source, u.magnitude_source, u.location, u.supplied_by_ssn] for u in (usgs[i] for i in used_usgs)],
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--ssn-sql", type=Path, default=ROOT / "sql", help="Carpeta sql/ de DWSismos en la revisión 8569667")
    cli.add_argument("--snapshot", type=Path, default=DATA / "usgs-snapshot")
    cli.add_argument("--manifest", type=Path, default=DATA / "usgs-manifiesto.json")
    cli.add_argument("--output", type=Path, default=DATA / "usgs-contraste.json")
    args = cli.parse_args()

    manifest = json.loads(args.manifest.read_text(encoding="utf-8-sig"))
    ssn, ssn_counts = parse_ssn(args.ssn_sql, manifest["ssn"])
    usgs, usgs_counts = parse_usgs(args.snapshot, manifest["files"])
    runs = {}
    for variant in ("original", "corrected"):
        candidates = prepare_candidates(ssn, usgs, variant)
        runs[f"{variant}_all"] = choose_pairs(candidates, usgs, exclude_unm=False)
        runs[f"{variant}_independent"] = choose_pairs(candidates, usgs, exclude_unm=True)
    result = package(ssn, usgs, runs, ssn_counts, usgs_counts, manifest)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(result, handle, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        handle.write("\n")

    print(f"SSN: {len(ssn):,}; ComCat: {len(usgs):,}; fechas movidas: {ssn_counts['fechas_movidas']:,}")
    for name, scenario in result["escenarios"].items():
        matched = scenario["numeradores"]["todos"]["4.5"]
        denominator = result["denominadores"]["todos"]["4.5"]
        print(f"{name}: {len(scenario['pares']):,} pares, M >= 4.5 {matched:,}/{denominator:,}; mediana km {scenario['mediana_km']}")


if __name__ == "__main__":
    main()
