"""Build AZCATL's public INEGI extracts. See docs/data/territory-sources.md."""
import argparse
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
from urllib.request import urlopen
import zipfile

import pyproj
import shapely


OUT = Path(__file__).resolve().parents[1] / "docs" / "data"
ITER = "https://www.inegi.org.mx/contenidos/programas/ccpv/2020/datosabiertos/iter/iter_00_cpv2020_csv.zip"
AGEE = "https://gaia.inegi.org.mx/wscatgeo/v2/geo/mgee"
ITER_SHA = "9342fdbd45bda5897f2b827a12904843b6f8fb85d4e72da299e09e4d2422ab60"
AGEE_SHA = "170c3ea5ff472f08ece97970dc90ad4ba8c6f503e33859655f315091c105cc91"
STATES = {f"{i:02}" for i in range(1, 33)}
DMS = re.compile(r"""(\d+)°(\d+)'([\d.]+)" ([NW])""")


def read_source(path, url, expected):
    if path:
        data = path.read_bytes()
    else:
        with urlopen(url, timeout=120) as response:
            data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != expected:
        raise ValueError(f"Source changed at {url}, SHA-256 {digest}. Review before updating.")
    return data


def decimal(text, direction):
    match = DMS.fullmatch(text.strip())
    if not match or match[4] != direction:
        raise ValueError(f"Unexpected coordinate {text!r}")
    deg, minutes, seconds = int(match[1]), int(match[2]), float(match[3])
    if not (0 <= minutes < 60 and 0 <= seconds < 60):
        raise ValueError(f"Invalid DMS {text!r}")
    value = deg + minutes / 60 + seconds / 3600
    return round(-value if direction == "W" else value, 6)


def census(data):
    places, states, keys = [], {}, set()
    sums = dict.fromkeys(STATES, 0)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        source = "iter_00_cpv2020/conjunto_de_datos/conjunto_de_datos_iter_00CSV20.csv"
        with io.TextIOWrapper(z.open(source), encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            fields = next(reader)
            required = "ENTIDAD NOM_ENT MUN NOM_MUN LOC NOM_LOC LONGITUD LATITUD ALTITUD POBTOT POBFEM POBMAS"
            if fields[:12] != required.split():
                raise ValueError("Unexpected ITER columns")
            for row in reader:
                state, name, municipality, mun, code, locality, lon, lat, _, pop, female, male = row[:12]
                if state == "00" or code in ("9998", "9999"):
                    continue  # national summaries and 1/2-dwelling subtotals
                if code == "0000":
                    if municipality == "000":
                        states[state] = dict(id=state, name=name, pop=int(pop),
                                             male=int(male), female=int(female))
                    continue
                key = state + municipality + code
                if key in keys or state not in STATES or municipality == "000":
                    raise ValueError(f"Invalid census key {key}")
                keys.add(key)
                if int(pop) <= 0:
                    continue
                lat, lon = decimal(lat, "N"), decimal(lon, "W")
                if not (14 < lat < 33 and -119 < lon < -86):
                    raise ValueError(f"Outside Mexico's bounding box {key}")
                sums[state] += int(pop)
                places.append(dict(name=locality, state=state, mun=mun,
                                   lat=lat, lon=lon, pop=int(pop)))
    if set(states) != STATES or sum(sums.values()) != 126_014_024:
        raise ValueError(f"Unexpected national census totals {sum(sums.values())}")
    for key, state in states.items():
        if not sums[key] == state["pop"] == state["male"] + state["female"]:
            raise ValueError(f"State total mismatch {state}")
    places.sort(key=lambda p: -p["pop"])
    return places, [states[k] for k in sorted(states)]


def outlines(data, totals):
    source = json.loads(data)
    features = sorted(source["features"], key=lambda f: f["properties"]["cve_ent"])
    if len(features) != len(totals):
        raise ValueError("Unexpected number of states")
    polygons = []
    for feature, state in zip(features, totals):
        props, geom = feature["properties"], feature["geometry"]
        if props["cve_ent"] != state["id"] or int(props["pob_total"]) != state["pop"]:
            raise ValueError(f"State mismatch {props}")
        if geom["crs"]["properties"]["name"] != "EPSG:6365":
            raise ValueError("Unexpected source datum")
        polygons.append(shapely.from_geojson(json.dumps(geom)))
    if not shapely.is_valid(polygons).all():
        raise ValueError("Invalid source geometries")
    # Process shared edges together to retain coincident state boundaries.
    transform = pyproj.Transformer.from_crs(6365, 4326, always_xy=True, allow_ballpark=False)
    wgs = shapely.transform(polygons, transform.transform, interleaved=False)
    simple = shapely.coverage_simplify(wgs, tolerance=0.005)
    result = {"type": "FeatureCollection", "metadatos": source["metadatos"], "features": []}
    for state, geom in zip(totals, simple):
        geometry = shapely.geometry.mapping(shapely.orient_polygons(geom))
        coord = geometry["coordinates"]
        for polygon in (coord if geometry["type"] == "MultiPolygon" else [coord]):
            for ring in polygon:
                if len(ring) < 4 or ring[0] != ring[-1]:
                    raise ValueError("Unclosed ring")
                if any(not (-119 < x < -86 and 14 < y < 33) for x, y in ring):
                    raise ValueError("Invalid longitude or latitude")
        result["features"].append({"type": "Feature",
            "properties": {"id": state["id"], "name": state["name"]}, "geometry": geometry})
    checked = shapely.get_parts(shapely.from_geojson(json.dumps(result)))
    if not shapely.is_valid(checked).all() or not shapely.coverage_is_valid(checked):
        raise ValueError("Invalid output polygons or overlapping boundaries")
    change = abs(shapely.area(checked) / shapely.area(wgs) - 1).max()
    if change >= 0.001:
        raise ValueError(f"Excessive planar area change {change}")
    print(f"Vertices {shapely.get_num_coordinates(checked).sum()}, max planar area change {change:.5%}")
    return result


def encode(value):
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n").encode()


def compress(data):
    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0, compresslevel=6) as f:
        f.write(data)
    return buffer.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iter", type=Path, help="Local ITER ZIP with the same SHA-256")
    parser.add_argument("--agee", type=Path, help="Local INEGI GeoJSON with the same SHA-256")
    args = parser.parse_args()
    places, states = census(read_source(args.iter, ITER, ITER_SHA))
    for minimum in (1, 2500, 50000):
        selection = [p for p in places if p["pop"] >= minimum]
        print(minimum, len(selection), sum(p["pop"] for p in selection))
    geo = outlines(read_source(args.agee, AGEE, AGEE_SHA), states)
    outputs = {"mexico.json": encode(geo), "state-totals.json": encode(states),
               "localities.json": encode([p for p in places if p["pop"] >= 2500]),
               "localities.json.gz": compress(encode(places))}
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in outputs.items():
        (OUT / name).write_bytes(data)
        print(name, len(data), hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()
