"""Reproduce el corte de la figura 4 a partir de los INSERT de AZCATL (8569667)."""
import argparse
import csv
from collections import Counter
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HEADER = ("id_sismo", "fecha_local", "magnitud", "latitud", "longitud",
          "profundidad_km", "poblacion_archivada", "impacto_economico", "referencia")


def sql_rows(path):
    """Leer el formato de estos volcados sin ejecutar sentencias SQL."""
    with path.open(encoding="utf-8-sig") as src:
        for n, line in enumerate(src, 1):
            line = line.strip()
            if not line:
                continue
            data = line.partition("VALUES ")[2] if line.startswith("INSERT ") else line
            if not data.startswith("(") or data[-2:] not in (");", "),"):
                raise ValueError(f"{path.name}, línea {n}: formato inesperado")
            yield next(csv.reader([data[1:-2]], quotechar="'", skipinitialspace=True))


def generate(sql, output):
    dates = {int(row[0]): row[2] for row in sql_rows(sql / "02-dim_tiempo.sql")
             if row[3] in ("2017", "2024")}
    states = {int(row[0]): (row[2], int(row[3])) for row in sql_rows(sql / "01-dim_zonas.sql")}
    events = {}
    magnitudes_2024 = []
    jalisco, all_2017 = 0, 0
    for row in sql_rows(sql / "03-dim_sismos.sql"):
        event_id = int(row[0])
        date = dates.get(event_id, "")
        if date.startswith("2017-") and row[6] == "JAL":
            jalisco += 1
        if row[1] == "NULL":
            continue
        mag = Decimal(row[1])
        if date.startswith("2024-") and mag >= 2:
            magnitudes_2024.append(mag)
        if mag >= 5:
            events[event_id] = row
            if date.startswith("2017-"):
                all_2017 += 1

    rows = []
    distribution = Counter()
    for fact in sql_rows(sql / "05-fact_impacto_sismos_imputed.sql"):
        event_id = int(fact[0])
        # La figura 4 usa la clave temporal del hecho, no el ordinal del evento.
        date = dates.get(int(fact[3]), "")
        if not date.startswith("2017-") or event_id not in events:
            continue
        event = events[event_id]
        pop = int(fact[4]) if fact[4] != "NULL" else 0
        impact = fact[5] if fact[5] != "NULL" else "0"
        name, state_population = states[int(fact[1])]
        if pop != state_population or name != event[7]:
            raise ValueError(f"Revisar entidad o población del evento {event_id}")
        distribution[name] += 1
        rows.append((event_id, date, *event[1:5], pop, impact, event[5]))

    rows.sort(key=lambda r: r[0])
    if len(rows) != 47 or len({r[0] for r in rows}) != 47:
        raise ValueError("El corte no coincide con los 47 identificadores únicos de la edición 8569667.")
    months = Counter(int(r[1][5:7]) for r in rows)
    # Los enteros representan medias unidades para evitar redondeos binarios.
    bins = Counter(int(Decimal(r[2]) * 2) for r in rows)
    labels = range(10, 17)
    # Object.values del PHP enumera primero las claves enteras y luego las otras.
    js_order = sorted(labels, key=lambda i: i % 2)
    population = sum(r[6] for r in rows)
    highest = max(rows, key=lambda r: Decimal(r[7]))
    if population != 185497428 or highest[0] != 101260 or len(magnitudes_2024) < 500:
        raise ValueError("Los datos no coinciden con los controles de la edición 8569667.")

    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8") as dest:
        writer = csv.writer(dest, lineterminator="\n")
        writer.writerow(HEADER)
        writer.writerows(rows)
    print("Figura 3, 2024 M >= 2. Total, máximo y magnitud en la posición 500:",
          len(magnitudes_2024), max(magnitudes_2024), sorted(magnitudes_2024, reverse=True)[499])
    print("2017, catálogo completo M >= 5 y Jalisco sin umbral:", all_2017, jalisco)
    print("Figura 4, filas del reporte:", len(rows), distribution.most_common())
    print("Enero a diciembre:", [months[i] for i in range(1, 13)])
    print("Histograma del PHP:", [bins[i] for i in js_order])
    print("Histograma ordenado:", [bins[i] for i in labels])
    print("Suma histórica:", population, "Mayor impacto económico:", highest)
    print("Magnitud máxima:", max(Decimal(r[2]) for r in rows))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sql", type=Path, default=ROOT / "sql", help="Directorio de los INSERT")
    parser.add_argument("--output", type=Path, default=ROOT / "docs" / "figuras" / "figura-4.csv",
                        help="Ruta del CSV de salida")
    args = parser.parse_args()
    generate(args.sql, args.output)
