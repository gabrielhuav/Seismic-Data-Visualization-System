"""Export the economic indicator for the impact-linked subset of the AZCATL release."""
import argparse
import gzip
import json
from pathlib import Path
from math import isfinite

from export_catalog import ROOT, sql_rows


def export(sql, output):
    # The array index matches id_sismo; null means there is no impact row.
    values = [None] * 319592
    for row in sql_rows(sql / "05-fact_impacto_sismos_imputed.sql"):
        i, time_id = int(row[0]), int(row[3])
        if not 0 <= i < len(values) or i != time_id or values[i] is not None:
            raise ValueError(f"Invalid or duplicate key {i}")
        value = float(row[5])
        if not isfinite(value):
            raise ValueError(f"Invalid impact at {i}")
        values[i] = value
    count = sum(v is not None for v in values)
    if count != 196576 or values[101260] != 10854723.374:
        raise ValueError("Impact records differ from the AZCATL source revision")
    with output.open("wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as stream:
        stream.write(json.dumps(values, separators=(",", ":"), allow_nan=False).encode("ascii"))
    print(f"{count:,} records with impact, {len(values)-count:,} without impact.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, default=ROOT / "sql")
    parser.add_argument("--output", type=Path, default=ROOT / "docs" / "data" / "impact.bin")
    args = parser.parse_args()
    export(args.sql, args.output)
