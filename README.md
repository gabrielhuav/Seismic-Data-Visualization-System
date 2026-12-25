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

El [sistema de AZCATL](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/) abre con el mapa de México. La pestaña Proximidad sustituye a Riesgo y conserva el enlace histórico. Consulta los sismos del Servicio Sismológico Nacional del **20 de enero de 1900 al 3 de abril de 2025**. Los filtros actualizan el mapa, las tres tarjetas y las cuatro gráficas del reporte.

**Abrir la interfaz de cada figura** &nbsp; [2 · Inicio](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/) · [3 · Sismos](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=sismos) · [4 · Reporte de 2017](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=riesgo&year=2017&min=5&impact=1#reporte) · [5 · Población](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=poblacion&palette=figure) · [Laboratorio](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/)


[**Reporte de resultados y método**](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/reporte/) · [Consulta completa de 2017 con M ≥ 5](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=riesgo&year=2017&min=5&impact=0#reporte)

## Capturas de AZCATL

[**Abrir la galería del artículo →**](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/) · [Ver las gráficas recalculadas de 2017](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#recalculo) · [Descargar los 47 registros](docs/figuras/figura-4.csv)

Estas son las capturas originales de las páginas 31 y 32 de [*Cuando México tiembla*](https://azcatl.azc.uam.mx/index.php/azcatl/article/download/75/110/2461#page=4). Selecciona una captura de las figuras 2 a 5 para abrir su versión interactiva. La galería conserva los originales a tamaño completo.

| Figura 2 · Pantalla de inicio | Figura 3 · Sismos y localidades |
| :---: | :---: |
| <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/"><img src="docs/figuras/figura-2.png" width="470" alt="Figura 2. Pantalla de bienvenida con el mapa de México"></a> | <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=sismos"><img src="docs/figuras/figura-3.png" width="470" alt="Figura 3. Mapa interactivo con sismos y población en 2024"></a> |
| **Figura 4 · Reporte de 2017** | **Figura 5 · Mapa de calor** |
| <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=riesgo&amp;year=2017&amp;min=5&amp;impact=1#reporte"><img src="docs/figuras/figura-4.png" width="470" alt="Figura 4. Indicadores y cuatro gráficas de 2017"></a> | <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=poblacion&amp;palette=figure"><img src="docs/figuras/figura-5.png" width="470" alt="Figura 5. Mapa de calor sísmico del centro y sur de México"></a> |

<details>
<summary><strong>Figura 6 · Ejecución en Docker Desktop y PostgreSQL</strong></summary>

<a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/figuras/#figura-6"><img src="docs/figuras/figura-6.png" width="470" alt="Figura 6. Sistema original ejecutándose en Docker Desktop"></a>

</details>

<sub>Villa Vargas, Hurtado Avilés y Climent Hernández (2026). Figuras 2–6, © Universidad Autónoma Metropolitana, <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>. Las capturas documentan la interfaz publicada. La galería distingue los resultados históricos de los cálculos actuales.</sub>

## Explorar el artículo

| Vista | Qué puedes comprobar |
| --- | --- |
| [Inicio · Figura 2](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/) | Mapa de México con acercamiento y desplazamiento. Si falla el fondo de OpenStreetMap, se conservan los límites estatales del INEGI. |
| [Sismos · Figura 3](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=sismos) | La selección de 2024 y M ≥ 2 devuelve **28,320** sismos. La imagen publicada mostraba solo 500. Cada número representa un grupo de sismos. Pulsa el grupo para acercarte. Las tres casillas controlan la actividad sísmica, los eventos y los estados poblados. |
| [Proximidad · Figura 4](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=riesgo&year=2017&min=5&impact=1#reporte) | De los 83 sismos de 2017 con M ≥ 5, **47** tienen registro de impacto. La captura destaca M 5.6 por la producción estatal archivada de Jalisco, una cifra que no mide pérdidas por evento. En los 47 registros el máximo es M 7.1 y se cuentan 894,309 residentes en cuatro localidades. Proximidad abre con los 83 eventos, máxima M 8.2 y 1,213,195 residentes en seis localidades. En ambas consultas se usan 50 km y un mínimo de 50,000 habitantes por localidad. [Consulta la reconstrucción histórica](docs/figuras/metodo.md). |
| [Población · Figura 5](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=poblacion&palette=figure) | Vista del centro y sur de México con los **83** sismos. Selecciona una clave azul para consultar el censo de la entidad. El botón bajo el zoom devuelve el mapa a la escala nacional. |
| [Economía](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=economia) | Consulta la producción bruta, el consumo intermedio y el valor agregado por entidad. |

En **Personalizar reporte** puedes acotar la búsqueda por entidad, localidad, profundidad, magnitud, población, producción y radio. Selecciona **Imprimir reporte** para guardarlo en PDF. En Sismos, una fecha específica acota la consulta a ese día. Cambiar de año borra la fecha.

### Cómo leer los resultados

- El mapa de Sismos sigue los umbrales de la página 31. Los epicentros son verdes con M < 4, amarillos desde 4 hasta menos de 6 y rojos desde 6. Los grupos toman color por cantidad. Las entidades aparecen en azul y puedes activar las localidades censales en **Personalizar reporte**.
- La captura de la figura 5 contiene círculos verdes con un mínimo de M 5. Para reproducir la imagen se usa verde hasta 5 inclusive, amarillo por encima de 5 y por debajo de 6, y rojo desde 6. [La escala del texto](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=poblacion&palette=text) está disponible en **Vista del mapa**. La publicación omite la fórmula del radio. El [tamaño aproximado de los círculos](docs/map.js) es gráfico e independiente del radio de consulta censal.
- En la figura 4 impresa aparecen 5,497,428 personas. La [revisión del almacén](docs/figuras/metodo.md) no permite reproducir esa cifra. La consulta interactiva cuenta una sola vez cada localidad censal de al menos 50,000 habitantes a 50 km o menos de algún epicentro. Al limitarse a los 47 registros históricos suma **894,309 habitantes** en cuatro localidades. Es una medida de proximidad.

- El visor parte de los **319,592** sismos. Exigir una fila de impacto en el almacén histórico dejaba fuera **123,016**. Los seis archivos SQL originales se conservan intactos.
- La entidad procede de la referencia textual del SSN. Un evento mar adentro puede tener como referencia una localidad de Jalisco. Tres referencias quedan sin asignar. La [consulta de Jalisco](olap/consultas.sql) arroja **670** eventos en 2017 por fecha local, sin umbral de magnitud. Los [47 registros de la figura 4](docs/figuras/metodo.md) se reproducen con la consulta histórica de 2017, M ≥ 5 y una fila de impacto. Incluye siete entidades y destaca el sismo de Cihuatlán, Jalisco. El recálculo corrige el orden de las barras y documenta la diferencia de población.
- Se utilizan las [189,432 localidades habitadas del Censo 2020](docs/data/territory-sources.md). Para reducir la descarga inicial, se carga el conjunto completo al elegir un mínimo inferior a 2,500 habitantes. El radio es una distancia geográfica. Por sí solo no permite inferir daños, intensidad o población afectada.
- [Economía](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/?view=economia) utiliza los [32 totales del cuadro 11.5 del INEGI](docs/data/economia_ce2019.csv) de los Censos Económicos 2019. Expresa la producción bruta total, el consumo intermedio y el valor agregado censal bruto en miles de pesos de 2018 del sector privado y paraestatal. Las tablas SQL, las capturas, el CSV histórico y el catálogo de estados original se conservan para reproducir el prototipo. La nueva capa se une por clave estatal solo en los dos visores. Los enlaces antiguos con el parámetro pbt requieren volver a elegir el umbral en la unidad documentada.
- Población y Proximidad cuentan cada localidad del Censo 2020 una vez, aunque quede cerca de varios epicentros. La entidad de referencia del SSN limita los sismos y no recorta la búsqueda a las fronteras estatales. La vista de círculos de la figura 5 se selecciona en el menú del mapa.
- Se mantienen el día local y la hora UTC de origen. Una [auditoría de las fechas](docs/laboratorio/auditoria.md) encontró 81 casos con dos días UTC posibles al terminar el horario de verano. El atlas avanzado usa la fecha del SSN para resolver esos casos y conserva la estimación inicial en el CSV.

Para verificar ambas consultas de 2017, la búsqueda entre entidades y los 32 totales de 2018, ejecuta `node scripts/check_atlas.mjs` con Node.js 22.12 o posterior. El [programa de extracción](scripts/extraer_ce2019.py) comprueba la unidad y la cobertura de cada tabulado del INEGI. Para contrastar la copia del visor con una descarga nueva, usa `python scripts/extraer_ce2019.py --salida economia_verificada.csv`. El programa requiere Python 3.10 o posterior y conexión al INEGI.

## Laboratorio de investigación

<p>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/atlas/"><img src="https://img.shields.io/badge/Atlas_avanzado-15529A?style=for-the-badge" alt="Abrir el atlas avanzado"></a>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/"><img src="https://img.shields.io/badge/Abrir_cubo_OLAP-006D66?style=for-the-badge" alt="Abrir cubo OLAP"></a>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/contraste.html"><img src="https://img.shields.io/badge/SSN_y_USGS-6F1D46?style=for-the-badge" alt="Comparar SSN y USGS"></a>
  <a href="https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/profundidad.html"><img src="https://img.shields.io/badge/Hipocentros_3D-254965?style=for-the-badge" alt="Explorar hipocentros en 3D"></a>
</p>

El laboratorio reúne desarrollos **posteriores al artículo**. El [inventario de aportaciones](docs/laboratorio/aportes.md) enlaza las prácticas públicas de 3BV1, 3CV2 y 3CV4 y distingue el trabajo original de cada equipo de las funciones que se integraron en esta edición.

- El [atlas avanzado](https://gabrielhuav.github.io/Seismic-Data-Visualization-System/laboratorio/atlas/) incluye el catálogo paginado, fechas UTC, intervalos personalizados, capas de densidad, círculos de la versión [std.php](src/std.php#L451-L455), exportaciones CSV y enlaces para compartir consultas.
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

El [visor histórico](src/) y las [capturas anteriores](screenshots/) se conservan como referencia. Los dos despliegues actuales utilizan la interfaz de `docs/`. Las teselas de [OpenStreetMap](https://www.openstreetmap.org/copyright) requieren conexión. Las fuentes [Roboto](docs/vendor/fonts/roboto-LICENSE.txt) y [Montserrat](docs/vendor/fonts/montserrat-LICENSE.txt) se sirven localmente bajo SIL OFL 1.1.

### Comprobaciones

```sh
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U sismos -d sismos -f /olap/controles.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U sismos -d sismos -f /olap/consultas.sql
python scripts/verify_site.py http://127.0.0.1:8096/ --postgres
python scripts/verify_site.py https://gabrielhuav.github.io/Seismic-Data-Visualization-System/
```

Con Node.js 22.12 o posterior, `node scripts/check_atlas.mjs` comprueba los filtros de las figuras 3 a 5, los 47 registros de impacto y su población cercana, las 20 combinaciones de ejes del cubo, las fechas ambiguas, el reporte de Jalisco y las distancias a localidades frente a un cálculo independiente por Haversine.

Para regenerar los datos usa Python 3.10 o posterior con la zona `America/Mexico_City` disponible. En Windows puedes instalarla con `python -m pip install tzdata`. El último comando descarga en memoria el corte del SSN fijado por su huella SHA-256.

```sh
python scripts/export_catalog.py
python scripts/export_impact.py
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
