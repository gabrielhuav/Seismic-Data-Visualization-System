# Auditoría de la fecha UTC de AZCATL

El almacén registra una fecha local junto a una hora UTC. La auditoría comprueba la reconstrucción del día UTC con una copia posterior del catálogo del Servicio Sismológico Nacional (SSN). Se encontraron pares únicos para **292,150 de 319,592 eventos** (91.41 %). La fecha almacenada coincidió con la fecha local del SSN en todos los pares.

## Qué se midió

La tabla cuenta cuántos días coinciden con la fecha UTC que publica el SSN. La columna de estimación mide la [reconstrucción original del laboratorio](../../scripts/export_catalog.py), antes de resolver las ambigüedades con el propio catálogo de referencia.

| Selección | Eventos de AZCATL | Pares únicos | Aciertos con fecha almacenada | Aciertos con fecha estimada | Exactitud de la estimación en los pares |
| --- | ---: | ---: | ---: | ---: | ---: |
| Almacén completo | 319,592 | 292,150 | 222,999 | 292,111 | 99.9867 % |
| Antes de 1996 | 9,259 | 9,259 | 6,806 | 9,259 | 100 % |
| Desde 1996 | 310,333 | 282,891 | 216,193 | 282,852 | 99.9862 % |
| Región del contraste | 315,497 | 288,191 | 219,973 | 288,152 | 99.9865 % |
| Región antes de 1996 | 8,707 | 8,707 | 6,388 | 8,707 | 100 % |
| Región desde 1996 | 306,790 | 279,484 | 213,585 | 279,445 | 99.9860 % |
| Región en septiembre de 2017, selección local | 5,836 | 5,836 | 4,627 | 5,836 | 100 % |
| Región en septiembre de 2017, selección UTC estimada | 5,819 | 5,819 | 4,627 | 5,819 | 100 % |

El corte de 1996 usa la fecha almacenada. La región comprende de 14 a 33° N y de 118 a 86° O, incluidos los extremos. Las filas se superponen. En septiembre de 2017, 1,209 de los 5,836 eventos seleccionados por fecha local cambian de día. Salen 28 hacia octubre y entran 11 de agosto al seleccionar por UTC.

## Cómo se formaron los pares

El [programa de auditoría](../../scripts/audit_utc.py) busca igualdad de hora UTC al segundo, magnitud, latitud, longitud y profundidad sin redondeo adicional. Exige que esa combinación aparezca una sola vez en cada catálogo completo. **Ninguna fecha interviene en la búsqueda.** Se toman los días locales y UTC del SSN después de formar los pares.

El insumo del SSN contiene 402,082 filas. Hay 17,649 sin una combinación numérica completa. Ninguna clave completa está repetida en los dos inventarios por separado. Entre los 27,442 eventos de AZCATL sin correspondencia exacta, uno es de 2015, 19,018 son de 2024 y 8,423 de 2025. La ausencia de pareja puede reflejar diferencias de versión o precisión. La exactitud observada en los pares no se puede extrapolar a estas filas. La comparación usa dos ediciones con origen común en el SSN y no comprueba de manera independiente las mediciones sismológicas.

## Por qué quedan 39 diferencias

Si la fecha local es D, se prueban la hora UTC del día D y la misma hora del día siguiente. Se conserva cada opción que devuelve el día local D al aplicar el huso del centro de México. El procedimiento usa UTC−6 fijo antes de 1996 y `America/Mexico_City` desde 1996. El desfase fijo es una aproximación para el catálogo histórico.

En **292,069 pares** solo hay un día UTC compatible y todos coinciden. Otros **81 pares** admiten dos días posibles al terminar el horario de verano. Por ejemplo, el 29 de octubre de 2017 a las 05:00 UTC todavía eran las 00:00 del día 29 en el centro de México. Veinticuatro horas más tarde eran las 23:00 del mismo día local. La fecha local y el reloj UTC por sí solos no distinguen estos casos.

El SSN confirma el primer día en 42 registros y el siguiente en 39. Las 39 diferencias son de un día y se concentran entre las 05:00 y las 05:59 UTC. Cinco cambian de mes. El orden de los identificadores tampoco garantiza una secuencia temporal, pues hay siete inversiones entre 291,259 parejas de registros adyacentes cotejados.

## Dos usos de la fecha

- El [atlas](../index.html) puede resolver las 81 ambigüedades mediante [utc-folds.json](../data/utc-folds.json), que asocia cada `id_sismo` de la revisión histórica con el día UTC nativo. El programa solo admite pares únicos con fecha local coincidente y día UTC compatible. Esta operación utiliza la respuesta de referencia y se excluye de la evaluación de exactitud.
- El [cubo](index.html) y el [contraste con ComCat](contraste.html) conservan la estimación para reproducir el método original del [equipo de Adrián Damas y Samuel Hernández](https://github.com/Actronix09/fuentes-alternas/tree/55ba6aec3f0779d03185d4b89f0b429c825a5c97/sismos-usgs). En la región hay 80 casos ambiguos, 41 confirmados y 39 corregibles. Frente al día almacenado cambian 74,927 días con la estimación y 74,966 al resolverlos. Las cifras de mes son 2,423 y 2,428. El recuento anual permanece en 205.

## Reproducción y procedencia

Desde la raíz del repositorio con Python 3.10 o posterior, ejecutar el siguiente comando para repetir la auditoría y comparar los dos JSON sin sobrescribirlos. El entorno debe disponer de la zona horaria IANA de Ciudad de México. La verificación se realizó con Python 3.10 y `tzdata==2023.3`.

```sh
python scripts/audit_utc.py --check
```

El script descarga el CSV en memoria y comprueba su SHA-256. Para una copia local idéntica usar `--ssn ruta/al/catalogo.csv`. Omitir `--check` regenera el diccionario y los [resultados agregados](datos/auditoria-utc.json). Se conserva intacto el [archivo de eventos](../data/manifest.json). El CSV de referencia queda fuera del sitio.

Fuente: SSN (2026), Universidad Nacional Autónoma de México, Instituto de Geofísica, [Servicio Sismológico Nacional](https://www.ssn.unam.mx/), México. [Catálogo de sismos](https://doi.org/10.21766/SSNMX/EC/MX), corte del 6 de noviembre de 2026 conservado en [Geosciences, revisión 61bdf734](https://github.com/gabrielhuav/Seismic_Data_Geosciences/tree/61bdf734d72bef9e43b2efb8d6c7c472b3b6576f/research-data/catalogs/ssn-mx). Los recuentos de esta auditoría corresponden a la presente edición del atlas.
