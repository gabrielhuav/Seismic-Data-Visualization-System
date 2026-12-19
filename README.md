<p align="center">
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/"><img src="docs/abrir.svg" width="376" alt="Abrir el atlas sísmico de México"></a>
</p>

<h1 align="center">Cuando México tiembla</h1>
<p align="center"><strong>La historia contada por los datos</strong><br>José Manuel Villa Vargas · Gabriel Hurtado Avilés · José Antonio Climent Hernández</p>

<p align="center">
  <a href="https://azcatl.azc.uam.mx/index.php/azcatl/article/view/75"><img src="https://img.shields.io/badge/AZCATL-Vol._4_%C2%B7_N.%C2%BA_6-6F1D46?style=for-the-badge" alt="AZCATL, volumen 4, número 6"></a>
  <a href="https://doi.org/10.24275/AZC2026E1004"><img src="https://img.shields.io/badge/DOI-10.24275%2FAZC2026E1004-006D66?style=for-the-badge&amp;logo=doi&amp;logoColor=white" alt="DOI del artículo 10.24275/AZC2026E1004"></a>
  <a href="https://azcatl.azc.uam.mx/index.php/azcatl/article/download/75/110/2461"><img src="https://img.shields.io/badge/Leer_el_art%C3%ADculo-PDF-9E4439?style=for-the-badge" alt="Leer el PDF"></a>
</p>
<p align="center">
  <a href="docs/data/manifest.json"><img src="https://img.shields.io/badge/SSN-319%2C592_sismos-146455?style=for-the-badge" alt="319,592 sismos del SSN"></a>
  <a href="docs/data/territory-sources.md"><img src="https://img.shields.io/badge/INEGI-32_entidades-2263A0?style=for-the-badge" alt="INEGI, 32 entidades"></a>
  <a href="#ejecución-local"><img src="https://img.shields.io/badge/Docker-PostgreSQL_17-254965?style=for-the-badge&amp;logo=docker&amp;logoColor=white" alt="Docker con PostgreSQL 17"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/C%C3%B3digo-MIT-6F1D46?style=for-the-badge" alt="Código con licencia MIT"></a>
</p>

El [atlas interactivo](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/) permite explorar el catálogo histórico del Servicio Sismológico Nacional entre el **20 de enero de 1900 y el 3 de abril de 2025**. Elige un periodo, acerca el mapa a una localidad y consulta cuántos habitantes registró el INEGI dentro del radio elegido. El reporte, las gráficas y las descargas se actualizan con los mismos filtros.

## Capturas de AZCATL

[**Abrir la galería del artículo →**](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/) · [Ver las gráficas recalculadas de 2017](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#recalculo) · [Descargar los 47 registros](docs/figuras/figura-4.csv)

Estas son las capturas originales de las páginas 31 y 32 de [*Cuando México tiembla*](https://azcatl.azc.uam.mx/index.php/azcatl/article/download/75/110/2461#page=4). Selecciona una imagen para ampliarla y consultar la vista correspondiente en el atlas.

| Figura 2 · Pantalla de inicio | Figura 3 · Sismos y localidades |
| :---: | :---: |
| <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-2"><img src="docs/figuras/figura-2.png" width="470" alt="Figura 2. Pantalla de bienvenida con el mapa de México"></a> | <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-3"><img src="docs/figuras/figura-3.png" width="470" alt="Figura 3. Mapa interactivo con sismos y población en 2024"></a> |
| **Figura 4 · Reporte de 2017** | **Figura 5 · Mapa de calor** |
| <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-4"><img src="docs/figuras/figura-4.png" width="470" alt="Figura 4. Indicadores y cuatro gráficas de 2017"></a> | <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-5"><img src="docs/figuras/figura-5.png" width="470" alt="Figura 5. Mapa de calor sísmico del centro y sur de México"></a> |

<details>
<summary><strong>Figura 6 · Ejecución en Docker Desktop y PostgreSQL</strong></summary>

<a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-6"><img src="docs/figuras/figura-6.png" width="470" alt="Figura 6. Sistema original ejecutándose en Docker Desktop"></a>

</details>

<sub>Villa Vargas, Hurtado Avilés y Climent Hernández (2026). Figuras 2–6, © Universidad Autónoma Metropolitana, <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>. Las capturas documentan la interfaz publicada. La galería distingue los resultados históricos de los cálculos actuales.</sub>

## Explorar el artículo

| Vista | Qué puedes comprobar |
| --- | --- |
| [Epicentros y localidades](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?year=2024&min=2&pop=50000) | En 2024 hay 28,320 eventos con M ≥ 2. El visor anterior mostraba hasta 500. El mapa usa verde por debajo de 4, amarillo desde 4 hasta menos de 6 y rojo desde 6. El azul identifica las localidades con al menos 50,000 habitantes. Al alejar el mapa, cada grupo toma el color de su evento de mayor magnitud. |
| [Jalisco en 2017](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?state=14&year=2017&min=#reporte) | Recuento mensual, magnitudes, profundidades y población cercana. Pulsa **Ver** en una fila del catálogo para ubicar el sismo. |
| [Mapa de calor](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?year=2017&min=5&mode=heat) | **Calor** conserva los colores por magnitud. [Círculos](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?year=2017&min=5&mode=circles) representa la magnitud con radios gráficos de 2<sup>M</sup> km, como en [std.php](src/std.php#L451-L455). El artículo no especifica el radio exacto de su figura 5. **Densidad** representa la concentración relativa de epicentros a la escala visible. |
| [Población](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=poblacion&cities=0) · [Economía](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=economia&cities=0) | Compara entidades y aplica filtros de población por localidad o producción estatal. |
| [Proximidad](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?year=2017&min=7&view=cercania&radius=150) | Cada localidad se cuenta una sola vez en la población conjunta, aunque esté cerca de varios epicentros. |

**Copiar enlace** conserva los filtros de la consulta. Para obtener un PDF usa **Imprimir reporte** y selecciona la opción de guardar como PDF de tu navegador. También puedes descargar el resumen, las localidades y todos los eventos filtrados en CSV.

### Cómo leer los resultados

- El visor parte de los **319,592** sismos. Exigir una fila de impacto en el almacén histórico dejaba fuera **123,016**. Los seis archivos SQL originales se conservan intactos.
- La entidad procede de la referencia textual del SSN. Un evento mar adentro puede tener como referencia una localidad de Jalisco. Tres referencias quedan sin asignar. La [consulta de Jalisco](olap/consultas.sql) arroja **670** eventos en 2017 por fecha local, sin umbral de magnitud. Los [47 registros de la figura 4](docs/figuras/metodo.md) se reproducen con la consulta histórica de 2017, M ≥ 5 y una fila de impacto. Incluye siete entidades y destaca el sismo de Cihuatlán, Jalisco. El recálculo corrige el orden de las barras y documenta la diferencia de población.
- Se utilizan las [189,432 localidades habitadas del Censo 2020](docs/data/territory-sources.md). Para reducir la descarga inicial, se carga el conjunto completo al elegir un mínimo inferior a 2,500 habitantes. El radio es una distancia geográfica. Por sí solo no permite inferir daños, intensidad o población afectada.
- La capa económica conserva la escala de `dim_economia`. El texto menciona 2019 y las referencias remiten a los Censos Económicos 2024. Falta confirmar la unidad y el año del extracto antes de interpretar los importes.
- Se mantienen el día local y la hora UTC de origen. Una [auditoría de las fechas](docs/laboratorio/auditoria.md) encontró 81 casos con dos días UTC posibles al terminar el horario de verano. El atlas usa la fecha del SSN para resolver esos casos y conserva la estimación inicial en el CSV.

## Laboratorio de investigación

<p>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/"><img src="https://img.shields.io/badge/Abrir_cubo_OLAP-006D66?style=for-the-badge" alt="Abrir cubo OLAP"></a>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/contraste.html"><img src="https://img.shields.io/badge/SSN_y_USGS-6F1D46?style=for-the-badge" alt="Comparar SSN y USGS"></a>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/profundidad.html"><img src="https://img.shields.io/badge/Hipocentros_3D-254965?style=for-the-badge" alt="Explorar hipocentros en 3D"></a>
</p>

El laboratorio reúne desarrollos **posteriores al artículo**. El [inventario de aportaciones](docs/laboratorio/aportes.md) enlaza las prácticas públicas de 3BV1, 3CV2 y 3CV4 y distingue el trabajo original de cada equipo de las funciones que se integraron en esta edición.

- El **cubo** permite cruzar dos dimensiones, abrir las observaciones de cada celda y comparar cortes. El [modelo para Mondrian](olap/README.md) adapta al dominio sísmico el ejercicio de agua del equipo EcoTrace documentado por Diana Valeria Casasola. El laboratorio web calcula las agregaciones en el navegador.
- El **contraste** explora cuánto cambia el enlace entre catálogos al combinar por error una fecha local con una hora UTC. Usa la regla horaria previa al cotejo con el SSN, para medirla sin introducir las respuestas de referencia. Consulta el [protocolo de reproducción](docs/laboratorio/datos/usgs-README.md), el [análisis de sensibilidad](docs/laboratorio/sensibilidad.md) y la [auditoría de las fechas](docs/laboratorio/auditoria.md).
- La **vista 3D** sitúa los hipocentros anteriores y posteriores a un evento. Puedes modificar el radio, la ventana temporal y la escala vertical. Identificar vecinos es un primer paso para estudiar secuencias. La proximidad por sí sola no establece que sean réplicas.

Como antecedentes de diseño, los sistemas de [agua](https://github.com/gabrielhuav/Data_Warehouse_IJCOPI) y [obras públicas](https://github.com/gabrielhuav/PublicMunicipalWorks_IJCOPI) de IJCOPI vinculan datos públicos con consultas reproducibles. Una línea posterior de trabajo, [Geosciences](https://gabrielhuav.github.io/Seismic_Data_Geosciences/), amplía la comparación de catálogos y secuencias a Norteamérica y mantiene su [propio repositorio](https://github.com/gabrielhuav/Seismic_Data_Geosciences).

## Ejecución local

Con Docker Desktop o Docker Engine y Compose v2, ejecuta desde el directorio del clon

```sh
docker compose up -d --build
```

Abre [el atlas local](http://127.0.0.1:8096/) cuando la base haya terminado de cargar. La primera ejecución tarda varios minutos. El servidor queda limitado a la interfaz local. Puedes elegir otro puerto con `SISMOS_PORT` y definir `SISMOS_PASSWORD` antes de inicializar el volumen de desarrollo. Para detener los servicios conservando la base, ejecuta `docker compose down`.

| Entorno | Origen del catálogo |
| --- | --- |
| GitHub Pages | Publica `main` desde `/docs`. El navegador descomprime el archivo estático generado por [el exportador](scripts/export_catalog.py). |
| Docker Compose | PostgreSQL 17 inicializa el [almacén](api/init.sql) y la [vista del cubo](olap/vistas.sql) en un volumen nuevo. Apache y PHP 8.3 sirven la misma interfaz y leen los registros de PostgreSQL mediante un cursor de solo lectura. |

El [visor histórico](src/) y las [capturas anteriores](screenshots/) se conservan como referencia. Los dos despliegues actuales utilizan la interfaz de `docs/`. Las calles de OpenStreetMap son opcionales y requieren conexión.

### Comprobaciones

```sh
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U sismos -d sismos -f /olap/controles.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U sismos -d sismos -f /olap/consultas.sql
python scripts/verify_site.py http://127.0.0.1:8096/ --postgres
python scripts/verify_site.py https://gabrielhuav.github.io/Seismic-Data-Visualization-System/
```

Con Node.js 22.12 o posterior, `node scripts/check_atlas.mjs` comprueba las 20 combinaciones de ejes del cubo, las fechas ambiguas, el reporte de Jalisco y las distancias a localidades frente a un cálculo independiente por Haversine.

Para regenerar los datos usa Python 3.10 o posterior con la zona `America/Mexico_City` disponible. En Windows puedes instalarla con `python -m pip install tzdata`. El último comando descarga en memoria el corte del SSN fijado por su huella SHA-256.

```sh
python scripts/export_catalog.py
python scripts/figura_4.py
python scripts/compare_usgs.py
python -B scripts/sensitivity.py
python scripts/audit_utc.py --check
```

Para las capas del INEGI consulta la [ficha de fuentes y preparación](docs/data/territory-sources.md). Los [créditos completos](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/creditos.html) identifican los insumos y las contribuciones. El software se distribuye bajo la [licencia MIT](LICENSE). El SSN, el INEGI, USGS y los proveedores de mapas conservan sus condiciones de uso y atribución.

## Citar el artículo

Villa Vargas, J. M., Hurtado Avilés, G. y Climent Hernández, J. A. (2026). [Cuando México tiembla: la historia contada por los datos](https://doi.org/10.24275/AZC2026E1004). *AZCATL*, 4(6), 28–33.

<details>
<summary>BibTeX</summary>

```bibtex
@article{VillaHurtadoCliment2026,
  author = {Villa Vargas, José Manuel and Hurtado Avilés, Gabriel and Climent Hernández, José Antonio},
  title = {Cuando México tiembla: la historia contada por los datos},
  journal = {AZCATL},
  volume = {4},
  number = {6},
  pages = {28--33},
  year = {2026},
  doi = {10.24275/AZC2026E1004}
}
```
</details>
