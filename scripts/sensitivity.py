"""Recompute one-to-one SSN–ComCat links over a fixed sensitivity grid."""
import gzip
import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

import compare_usgs as cc


class Event(NamedTuple):
    id: int
    magnitude: float
    latitude: float
    longitude: float
    original: datetime
    corrected: datetime
    reviewed: datetime
    shifted: datetime


# One change at a time. The first two values multiply both historical
# and modern limits. The last value is the absolute magnitude bound.
GRID = [
    ("Central", 1, 1, 1),
    ("Tiempo × 0.5", .5, 1, 1),
    ("Tiempo × 2", 2, 1, 1),
    ("Distancia × 0.5", 1, .5, 1),
    ("Distancia × 2", 1, 2, 1),
    ("Magnitud 0.5", 1, 1, .5),
    ("Magnitud 1.5", 1, 1, 1.5),
]
VARIANTS = ("original", "corrected", "reviewed", "shifted")


def read_events():
    folder = cc.ROOT / "docs/data"
    binary = folder / "events.bin"
    metadata = json.loads((folder / "manifest.json").read_bytes())
    if hashlib.sha256(binary.read_bytes()).hexdigest() != metadata["sha256"]:
        raise ValueError("Unexpected AZCATL extract")
    folds = json.loads((folder / "utc-folds.json").read_bytes())
    events = []
    with gzip.open(binary, "rt", encoding="utf-8") as stream:
        for line in stream:
            event_id, stored, estimated, clock, mag, lat, lon, _, _, _ = json.loads(line)
            if not cc.region_contains(lat, lon):
                continue
            original = datetime.fromisoformat(stored + "T" + clock).replace(tzinfo=timezone.utc)
            corrected = cc.corrected_time(original.date(), original.time())
            if corrected.date().isoformat() != estimated:
                raise ValueError(f"Rule disagrees with extract at {event_id}")
            reviewed = corrected
            if str(event_id) in folds:
                reviewed = datetime.fromisoformat(folds[str(event_id)] + "T" + clock).replace(tzinfo=timezone.utc)
            events.append(Event(event_id, mag, lat, lon, original, corrected, reviewed,
                                reviewed + timedelta(days=7)))
    if len(events) != 315497 or len(folds) != 81 or sum(e.reviewed != e.corrected for e in events) != 39:
        raise ValueError("Unexpected cohort or UTC correction set")
    return events


def check_central(name, pairs, public, published):
    # Compare every ID pair across all magnitudes, before thresholding.
    expected = [(row[0], published["usgs"][row[1]][0])
                for row in published["escenarios"][name]["pares"]]
    actual = [(row[0], public[row[1]].id) for row in pairs]
    if actual != expected:
        raise ValueError(f"Central assignment mismatch for {name}")


def main():
    source = json.loads((cc.DATA / "usgs-manifiesto.json").read_bytes())
    published = json.loads((cc.DATA / "usgs-contraste.json").read_bytes())
    public, _ = cc.parse_usgs(cc.DATA / "usgs-snapshot", source["files"])
    events = read_events()
    eligible = {e.id for e in events if e.magnitude >= 4.5}
    if len(eligible) != 6369 or len(public) != 25046:
        raise ValueError("Unexpected cohort")
    print("Changed dates M >= 4.5:", sum(e.reviewed != e.corrected and e.id in eligible for e in events))
    for index, (label, time, radius, mag) in enumerate(GRID):
        results = {}
        for variant in VARIANTS:
            candidates = cc.prepare_candidates(events, public, variant, time_factor=time,
                                               radius_factor=radius, mag_limit=mag)
            for exclude, network in ((False, "all"), (True, "independent")):
                pairs = cc.choose_pairs(candidates, public, exclude_unm=exclude)
                if index == 0 and variant in ("original", "corrected"):
                    check_central(f"{variant}_{network}", pairs, public, published)
                    print(f"Verified {variant}_{network}: {len(pairs)} ordered pairs")
                # Keep all events in the competition for partners.
                results[network, variant] = {i: j for i, j, *_ in pairs if i in eligible}
        for network, title in (("all", "Todas"), ("independent", "Sin UNM")):
            old, rule, reviewed, control = [results[network, v] for v in VARIANTS]
            gain = 100 * (len(reviewed) - len(old)) / len(eligible)
            differences = sum(rule.get(i) != reviewed.get(i) for i in eligible)
            print(f"| {label} | {title} | {len(old)} | {len(rule)} | {len(reviewed)} |"
                  f" {gain:+.2f} | {differences} | {len(control)} |", flush=True)


if __name__ == "__main__":
    main()
