# Población y contornos de México

Fuente: INEGI, [Censo de Población y Vivienda 2020](https://www.inegi.org.mx/programas/ccpv/2020/), Principales resultados por localidad (ITER), [archivo nacional en CSV comprimido](https://www.inegi.org.mx/contenidos/programas/ccpv/2020/datosabiertos/iter/iter_00_cpv2020_csv.zip).

Fuente: INEGI, Marco Geoestadístico, diciembre de 2025, [áreas geoestadísticas estatales](https://gaia.inegi.org.mx/wscatgeo/v2/geo/mgee) del [Catálogo Único](https://www.inegi.org.mx/servicios/catalogounico.html). El servicio incluye población del Censo 2020.

Los autores del proyecto prepararon estos extractos y las transformaciones descritas aquí. El INEGI publica la información de origen y establece sus [términos de libre uso](https://www.inegi.org.mx/inegi/terminos.html).

## Cómo interpretar las capas

Cada punto representa una localidad censal en su coordenada de referencia. Las cifras describen residentes en 2020. La proximidad de un sismo a ese punto no permite saber cuántas personas sintieron el movimiento, sufrieron daños o estaban presentes en la fecha del evento.

| Selección inclusiva | Localidades | Habitantes en 2020 |
| --- | ---: | ---: |
| Todas las habitadas | 189 432 | 126 014 024 |
| Desde 2 500 habitantes | 4 189 | 99 030 496 |
| Desde 50 000 habitantes | 232 | 67 104 288 |

- [localities.json](localities.json) contiene las localidades con al menos 2 500 habitantes para reducir la carga inicial. [localities.json.gz](localities.json.gz) contiene **todo** el catálogo con población positiva. Al descomprimirlo, se reemplaza la lista inicial. Concatenarlas duplicaría las localidades de mayor tamaño.
- Ambas listas se ordenan por población descendente. Cada registro contiene el nombre censal (`name`), la clave de entidad de dos dígitos (`state`), el municipio o demarcación (`mun`), la latitud norte (`lat`), la longitud oeste con signo negativo (`lon`) y el total de personas (`pop`). Se convierten grados, minutos y segundos a grados decimales con seis decimales. Un nombre de localidad puede repetirse.
- Se verifica que cada clave compuesta de entidad, municipio y localidad sea única antes de retirar las dos últimas claves del extracto. Se excluyen los totales nacionales, estatales y municipales y los subtotales de localidades con una o dos viviendas, códigos `0000`, `9998` y `9999`. Se conservan las localidades individuales correspondientes.
- [state-totals.json](state-totals.json) toma las filas estatales del ITER con `MUN=000` y `LOC=0000`. Incluye `id`, `name`, `pop`, `male` y `female`. Los totales de hombres (61 473 390) y mujeres (64 540 634) y la suma de localidades cuadran con la población en cada entidad. Las 96 cifras estatales de población total y por sexo coinciden con [dim_zonas en la revisión de referencia](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667cf4f46fab640dba3f82a7b324ca7efaf7/sql/01-dim_zonas.sql). Usar `entidad` con dos dígitos para el cruce. El identificador interno `id_zonas` comienza en cero y siete nombres difieren por acentos.
- [mexico.json](mexico.json) es una colección GeoJSON con 32 entidades, `properties.id` y `properties.name`. Los 398 componentes poligonales conservan sus islas y huecos. El script transforma las coordenadas de México ITRF2008 (EPSG:6365) a WGS84 (EPSG:4326) en orden longitud, latitud. Simplifica los bordes compartidos conjuntamente con tolerancia de 0.005 grados, pasando de 1 014 750 a 26 894 vértices. Comprueba anillos cerrados, rangos, geometrías válidas y ausencia de solapamientos en la cobertura resultante. El cambio relativo máximo de área plana por entidad es de 0.0561 % redondeado hacia arriba, un control de simplificación en grados cuadrados.

La cartografía de 2025 sirve de contexto visual para el censo de 2020. La pertenencia estatal de cada localidad procede del ITER. Evítese asignar localidades por intersección con estos límites simplificados o inferir una entidad para un epicentro marítimo a partir de la localidad más cercana.

## Reproducción

Desde la raíz del repositorio, en un entorno virtual de Python 3.10, con las versiones usadas para producir esta copia, ejecutar

```sh
python -m pip install numpy==1.24.3 shapely==2.1.2 pyproj==3.7.1
python scripts/territory.py
```

El [script](../../scripts/territory.py) comprueba la huella de cada descarga antes de escribir las cuatro salidas. El servicio cartográfico se actualiza. Si las huellas cambian, se requiere revisar la nueva edición o proporcionar los archivos originales con `--iter ruta/al.zip --agee ruta/al.geojson`. El GeoJSON de entrada es la respuesta completa del servicio, sin cambiar espacios ni codificación.

| Entrada | SHA-256 |
| --- | --- |
| ITER nacional | `9342fdbd45bda5897f2b827a12904843b6f8fb85d4e72da299e09e4d2422ab60` |
| Áreas geoestadísticas estatales | `170c3ea5ff472f08ece97970dc90ad4ba8c6f503e33859655f315091c105cc91` |

Los datos y documentos de origen conservan su atribución y sus respectivas condiciones de uso. Para las demás fuentes, consultar los [créditos del visor](../creditos.html).
