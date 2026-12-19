# Reproducción del contraste SSN–ComCat

`usgs-manifiesto.json` identifica las revisiones, los dos archivos SQL del SSN y los 46 CSV congelados de ComCat. `usgs-snapshot/` guarda los CSV exactos del insumo. `usgs-contraste.json` contiene las cuatro asignaciones de pares, los registros enlazados y los denominadores mostrados por el [laboratorio](../contraste.html).

## Ejecutar desde el clon

Usa Python 3.10 o posterior con datos IANA de zonas horarias. Si Python no encuentra `America/Mexico_City` en tu equipo, instala `tzdata` con `python -m pip install tzdata`. Ejecuta desde la raíz del clon que contiene `scripts/`, `docs/` y `sql/`.

```sh
python scripts/compare_usgs.py
python -m http.server --bind 127.0.0.1 --directory docs
```

La página queda en `http://127.0.0.1:8000/laboratorio/contraste.html`. Para generar los datos desde un directorio de trabajo que sólo contiene la ampliación, indica la ruta al SQL de un clon en la revisión `8569667`.

```sh
python scripts/compare_usgs.py --ssn-sql /ruta/al/clon-original/sql
```

Las rutas predeterminadas parten de la ubicación del script. La regeneración no necesita descargar catálogos, consultar una API ni iniciar PostgreSQL. La página carga el JSON ya generado desde el mismo sitio. El programa comprueba los 48 identificadores de objetos Git y admite archivos locales con fin de línea CRLF. Si una revisión o archivo no coincide, se detiene antes de escribir resultados. En la ejecución verificada, el SHA-256 de `usgs-contraste.json` recién generado fue `7c89d3ed831d7e7cbdd0fd3f3db52797aa86f8b1b71ac1ad3ab0982755c1ce4d`.

## Controles y límites

- El catálogo procesado incluye 315,497 registros SSN en el rectángulo del estudio y cambia de día UTC 74,927 de ellos. La copia congelada suma 25,046 registros ComCat válidos y puede diferir de una descarga actual o de una captura anterior del equipo.
- En el umbral M ≥ 4.5, los cuatro escenarios usan los mismos 6,369 registros SSN. Con todas las redes, la fecha original y la reconstruida dan 4,090 y 5,318 pares. Tras excluir UNM antes de asignar, dan 3,608 y 4,687 pares. Los dos catálogos emplean distintas escalas de magnitud.
- «Sin UNM» excluye ComCat si `net`, `locationSource` o `magSource` identifica UNM. La asignación 1:1 se vuelve a calcular, pues una solución antes descartada puede ocupar un lugar disponible. El control de procedencia reduce la autorreferencia visible en esos campos. Evalúa coincidencias por proximidad y no dispone de un conjunto adjudicado de todos los pares.
- Antes de 1964 se usan 120 segundos y 250 km. Desde 1964 se usan 30 segundos y 100 km. La diferencia de magnitud puede llegar a 1. La reconstrucción presupone UTC−6 antes de 1996 y aplica `America/Mexico_City` en adelante. Los resultados pueden cambiar al ajustar ventanas, zona histórica o regla de asignación.

## Fuentes y licencias

- Servicio Sismológico Nacional, Instituto de Geofísica, UNAM. Se usan los dos SQL publicados con la revisión AZCATL `8569667`. Cita el [Catálogo de sismos del SSN](https://doi.org/10.21766/SSNMX/EC/MX) y la [publicación AZCATL](https://doi.org/10.24275/AZC2026E1004). El [aviso del SSN](https://www.ssn.unam.mx/aviso-legal/) rige los datos de origen. La [licencia MIT del repositorio AZCATL](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667/LICENSE) cubre su software y documentación.
- U.S. Geological Survey, [ANSS Comprehensive Earthquake Catalog](https://doi.org/10.5066/F7MS3QZH). Los valores de ComCat proceden de varias redes. El USGS considera de dominio público en Estados Unidos los datos que produce y pide atribución. Conserva el crédito de las redes contribuyentes que figuran en los CSV y consulta sus condiciones para reutilizar productos de terceros. [Créditos y derechos del USGS](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits), [procedencia de ComCat](https://earthquake.usgs.gov/data/comcat/).
- Adrián Damas Garnica y Samuel Rodrigo Hernández Barrios. El equipo publicó el corte de ComCat y el procedimiento original en [`fuentes-alternas` `55ba6ae`](https://github.com/Actronix09/fuentes-alternas/tree/55ba6ae/sismos-usgs). El [código estudiantil se publica con licencia MIT](https://github.com/Actronix09/fuentes-alternas/blob/55ba6ae/LICENSE). Los datos conservan el crédito y las condiciones de sus fuentes.
