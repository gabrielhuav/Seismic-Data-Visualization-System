"""Audit AZCATL calendar days against native SSN dates without matching on date."""
import argparse
from collections import Counter
import csv
from datetime import date, datetime, timedelta, timezone
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
from urllib.request import urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://raw.githubusercontent.com/gabrielhuav/Seismic_Data_Geosciences/61bdf734d72bef9e43b2efb8d6c7c472b3b6576f/research-data/catalogs/ssn-mx/ssn_19000101_20261106.csv"
EXPECTED = "0601c65544bc95ef865d3440e5e6d84249acdebd8edfb379669597096543f993"
EVENTS = ROOT / "docs/data/events.bin"
OUTPUT = ROOT / "docs/laboratorio/datos/auditoria-utc.json"
FOLDS = ROOT / "docs/data/utc-folds.json"
CENTRAL = ZoneInfo("America/Mexico_City")
FIXED = timezone(-timedelta(hours=6))


def read_ssn(path):
    if path:
        raw = path.read_bytes()
    else:
        with urlopen(SOURCE, timeout=120) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != EXPECTED:
        raise ValueError("Unexpected SHA-256 of the SSN snapshot")
    index = {}
    n = skipped = 0
    rows = csv.reader(io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig", newline=""))
    for _ in range(4):
        next(rows)
    header = next(rows)
    if header[:6] != ["Fecha UTC", "Hora UTC", "Magnitud", "Latitud", "Longitud", "Profundidad"] or header[7] != "Fecha local":
        raise ValueError("Unexpected SSN columns")
    for row in rows:
        if len(row) != len(header):
            continue  # non-tabular footer
        n += 1
        try:
            values = tuple(map(float, row[2:6]))
            if not all(map(math.isfinite, values)):
                raise ValueError
        except ValueError:
            skipped += 1
            continue
        key = (row[1], *values)
        # None marks a repeated signature, never choose one candidate by date.
        index[key] = None if key in index else (row[0], row[7])
    if n != 402082:
        raise ValueError(f"Unexpected SSN row count {n}")
    return index, {"rows": n, "incomplete": skipped, "duplicateKeys": sum(v is None for v in index.values()),
                   "duplicateRows": n - skipped - sum(v is not None for v in index.values())}


def read_azcatl():
    manifest = json.loads((EVENTS.parent / "manifest.json").read_bytes())
    digest = hashlib.sha256(EVENTS.read_bytes()).hexdigest()
    if digest != manifest["sha256"]:
        raise ValueError("AZCATL events.bin does not match its manifest")
    rows = []
    seen = set()
    repeated = set()
    with gzip.open(EVENTS, "rt", encoding="utf-8") as stream:
        for line in stream:
            event_id, day, reconstructed, clock, mag, lat, lon, depth, _, _ = json.loads(line)
            if event_id != len(rows):
                raise ValueError("The AZCATL event IDs changed")
            key = (clock, mag, lat, lon, depth)
            if key in seen:
                repeated.add(key)
            seen.add(key)
            rows.append((key, day, reconstructed))
    if len(rows) != manifest["events"] or len(rows) != 319592:
        raise ValueError("Unexpected AZCATL row count")
    return rows, repeated, {"rows": len(rows), "duplicateKeys": len(repeated),
                            "duplicateRows": len(rows) - len(seen) + len(repeated),
                            "sha256": digest, "source": manifest["source"]}


def delta(left, right):
    return 0 if left == right else (date.fromisoformat(left) - date.fromisoformat(right)).days


def compatible_days(day, clock):
    """Test both possibilities without consulting the SSN or the reconstructed day."""
    d0 = datetime.fromisoformat(day + "T" + clock).replace(tzinfo=timezone.utc)
    zone = CENTRAL if d0.year >= 1996 else FIXED
    return tuple(t.date().isoformat() for t in (d0, d0 + timedelta(days=1))
                 if t.astimezone(zone).date() == d0.date())


class Summary:
    def __init__(self):
        self.counts = Counter(rows=0, duplicateAZ=0, duplicateSSN=0, noMatch=0,
                              matched=0, localExact=0, storedExactUTC=0, reconstructedExactUTC=0,
                              fixed=0, worsened=0, neitherExact=0,
                              ambiguousDays=0, ambiguousMatched=0, ambiguousExact=0,
                              singleDayMatched=0, singleDayExact=0, noCompatibleDay=0)
        self.before = Counter()
        self.after = Counter()

    def add(self, status, local_ok, before, after, options):
        self.counts["rows"] += 1
        self.counts[status] += 1
        self.counts["noCompatibleDay"] += options == 0
        self.counts["ambiguousDays"] += options == 2
        if status != "matched":
            return
        self.counts["ambiguousMatched"] += options == 2
        self.counts["ambiguousExact"] += options == 2 and after == 0
        self.counts["singleDayMatched"] += options == 1
        self.counts["singleDayExact"] += options == 1 and after == 0
        self.counts["localExact"] += local_ok
        self.counts["storedExactUTC"] += before == 0
        self.counts["reconstructedExactUTC"] += after == 0
        self.counts["fixed"] += before != 0 and after == 0
        self.counts["worsened"] += before == 0 and after != 0
        self.counts["neitherExact"] += before != 0 and after != 0
        self.before[before] += 1
        self.after[after] += 1

    def report(self):
        c = self.counts
        return dict(c, coveragePct=round(100 * c["matched"] / c["rows"], 6),
                    storedAccuracyPct=round(100 * c["storedExactUTC"] / c["matched"], 6),
                    reconstructedAccuracyPct=round(100 * c["reconstructedExactUTC"] / c["matched"], 6),
                    storedMinusNativeDays=dict(sorted(self.before.items())),
                    reconstructedMinusNativeDays=dict(sorted(self.after.items())))


def audit(ssn_path):
    ssn, ssn_stats = read_ssn(ssn_path)
    rows, repeated, az_stats = read_azcatl()
    groups = {name: Summary() for name in ("all", "before1996", "since1996", "region",
              "regionBefore1996", "regionSince1996", "regionSep2017Local", "regionSep2017Reconstructed")}
    missing_years, fall_days, errors_by_hour = Counter(), Counter(), Counter()
    native_outside = reconstructed_outside = departures = arrivals = 0
    resolved = {}
    inversions = adjacent = 0
    previous = None
    for event_id, (key, day, utc) in enumerate(rows):
        clock, _, lat, lon, _ = key
        candidates = compatible_days(day, clock)
        if len(candidates) == 2:
            fall_days[day] += 1
        reconstructed_outside += utc not in candidates
        periods = ["all", "before1996" if day < "1996" else "since1996"]
        if 14 <= lat <= 33 and -118 <= lon <= -86:
            periods.extend(("region", "regionBefore1996" if day < "1996" else "regionSince1996"))
            if day.startswith("2017-09"):
                periods.append("regionSep2017Local")
                departures += not utc.startswith("2017-09")
            if utc.startswith("2017-09"):
                periods.append("regionSep2017Reconstructed")
                arrivals += not day.startswith("2017-09")
        local_ok = before = after = None
        current = None
        if key in repeated:
            status = "duplicateAZ"
        elif key not in ssn:
            status = "noMatch"
            missing_years[day[:4]] += 1
        elif ssn[key] is None:
            status = "duplicateSSN"
        else:
            status = "matched"
            native, local = ssn[key]
            local_ok = day == local
            before, after = delta(day, native), delta(utc, native)
            native_outside += native not in candidates
            if len(candidates) == 2 and local_ok and native in candidates:
                resolved[str(event_id)] = native
            if after:
                errors_by_hour[clock[:2]] += 1
            current = (native, clock)
            if previous is not None:
                adjacent += 1
                inversions += current < previous
        previous = current
        for period in periods:
            groups[period].add(status, local_ok, before, after, len(candidates))
    if len(resolved) != 81 or len(resolved) != groups["all"].counts["ambiguousDays"]:
        raise ValueError("Missing or unexpected ambiguous UTC days. Check the inputs and time zone data.")
    return {"source": SOURCE, "sourceSHA256": EXPECTED, "ssn": ssn_stats, "azcatl": az_stats,
            "key": ["Hora UTC", "Magnitud", "Latitud", "Longitud", "Profundidad"],
            "periodBasis": "AZCATL stored date, except regionSep2017Reconstructed",
            "box": {"latitude": [14, 33], "longitude": [-118, -86]},
            "diagnostic": {
                "unmatchedByLocalYear": dict(sorted(missing_years.items())),
                "ambiguousByLocalDay": dict(sorted(fall_days.items())),
                "errorsByUTCHour": dict(sorted(errors_by_hour.items())),
                "nativeOutsideCandidates": native_outside,
                "reconstructedOutsideCandidates": reconstructed_outside,
                "resolvedWithSSN": len(resolved),
                "adjacentMatched": adjacent, "nativeUTCInversions": inversions,
                "regionSep2017FromAugust": arrivals, "regionSep2017ToOctober": departures,
            },
            "groups": {name: summary.report() for name, summary in groups.items()}}, resolved


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ssn", type=Path, help="Existing local SSN CSV of the pinned revision")
    parser.add_argument("--check", action="store_true", help="Verify saved results without overwriting")
    args = parser.parse_args()
    result, resolved = audit(args.ssn)
    encoded = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if json.loads(encoded) != json.loads(OUTPUT.read_bytes()) or resolved != json.loads(FOLDS.read_bytes()):
            raise SystemExit("Audit differs from the published results")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(encoded, encoding="utf-8", newline="\n")
        FOLDS.write_text(json.dumps(resolved, indent=2) + "\n", encoding="utf-8", newline="\n")
    for key, group in result["groups"].items():
        print(key, group["rows"], group["matched"], group["storedExactUTC"], group["reconstructedExactUTC"])
    print("Ambiguous calendar days resolved from SSN:", len(resolved))
