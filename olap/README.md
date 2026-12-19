# Cubo de sismos para PostgreSQL y Mondrian 8

En septiembre de 2017, la fecha local agrupa **5,836** sismos dentro de la región de cotejo. La fecha UTC reconstruida agrupa **5,819**. De los 1,209 sismos de septiembre local que cambian de día, 28 pasan a octubre. Otros 11 llegan desde agosto. La diferencia neta de 17 registros se explica por esos cruces de mes.

El [laboratorio web](../docs/laboratorio/) calcula el cubo en JavaScript sobre el catálogo del SSN. Para reproducir y contrastar esos resultados, esta carpeta aporta una vista de PostgreSQL, un esquema de Mondrian 8 y siete pares de consultas SQL y MDX. El servicio web del proyecto funciona sin instalar Mondrian ni Saiku.

## Reproducir el análisis

1. Desde la raíz del repositorio, inicia PostgreSQL con `docker compose up -d db`. Espera a que `docker compose ps` indique que el servicio está listo. El arranque de una base nueva ejecuta [la carga del catálogo](../api/init.sql) y [la vista del cubo](vistas.sql).
2. Si el volumen ya contiene `azcatl.eventos` y falta el cubo, aplica la vista con `docker compose exec -T db psql -U sismos -d sismos -v ON_ERROR_STOP=1 -f /olap/vistas.sql`. La vista se puede actualizar sin borrar el volumen.
3. Ejecuta los [controles](controles.sql) y las [consultas](consultas.sql) sobre la edición de AZCATL.

```sh
docker compose exec -T db psql -U sismos -d sismos -v ON_ERROR_STOP=1 -f /olap/controles.sql
docker compose exec -T db psql -U sismos -d sismos -v ON_ERROR_STOP=1 -f /olap/consultas.sql
```

### Consultar el cubo desde Mondrian

Para la comprobación MDX se necesita una instalación independiente con acceso a PostgreSQL. En la red de Compose, el destino JDBC es `jdbc:postgresql://db:5432/sismos`. El servicio de base de datos del proyecto carece de puerto publicado en el host. Configura una cuenta de lectura con acceso a la base, uso del esquema `azcatl` y permiso `SELECT` sobre `azcatl.cubo_sismos`.

En [Mondrian Server con Saiku](https://github.com/a11global/mondrian-server), ajusta `databaseUrl` a la conexión disponible y `mondrianSchemaFile` a la ruta de [sismos.xml](sismos.xml) que puede leer ese servidor. Mantén las credenciales fuera del repositorio. Recarga el esquema, selecciona el cubo **Sismos** y ejecuta un solo bloque de [consultas.mdx](consultas.mdx) cada vez. Compara las celdas con el bloque SQL del mismo número. Si cambias de edición del catálogo, vacía la caché de Mondrian antes de comparar.

El XML sigue el [modelo de esquema de Mondrian 8.3](https://github.com/pentaho/mondrian/blob/8.3/mondrian/src/main/java/mondrian/olap/Mondrian.xml) y usa dimensiones privadas sobre la misma relación que los hechos, como en el [ejemplo FoodMart](https://github.com/pentaho/mondrian/blob/8.3/demo/FoodMart.xml). Los bloques MDX son plantillas para verificar en el motor instalado. El control SQL y la validación estructural del XML no comprueban la ejecución del servidor MDX.

## Modelo y grano

Cada fila de `azcatl.cubo_sismos` corresponde a un `id_sismo` de `azcatl.eventos`. La única unión adicional busca la sigla en el catálogo de entidades por una clave única. Los tres registros sin correspondencia se conservan como `SIN ENTIDAD`. La tabla histórica de impactos tiene una cobertura distinta y queda fuera de la agregación.

| Dimensión | Miembros o jerarquía |
| --- | --- |
| Local | Año → mes → día de la fecha del almacén |
| UTC | Año → mes → día de la fecha UTC reconstruida |
| Lugar | Sigla de la entidad mencionada en la referencia del SSN |
| Cobertura | Cotejo o resto del catálogo |
| Magnitud | Intervalos definidos por 3, 4, 4.5, 5, 6 y 7 |
| Profundidad | Intervalos definidos por 0, 10, 30, 70 y 300 km |

El límite inferior de cada intervalo está incluido y el superior queda fuera. Los valores faltantes forman una categoría propia. Las medidas son el recuento de eventos, el recuento con magnitud de al menos 4.5, magnitud máxima y media, profundidad media, registros con ambas fechas y cambios de día, mes y año. La proporción de cambios de día divide los cambios entre los registros con ambas fechas. Las medias se calculan sobre las mediciones presentes. La magnitud media es descriptiva y no estima energía liberada.

Para comparar meses, usa **Local** o **UTC** por separado. Filtrar ambas dimensiones por septiembre en la misma consulta selecciona la intersección de los cortes y descarta los eventos que cruzan un límite mensual. En la web, el eje Mes reúne todos los años elegidos. En Mondrian, cada mes pertenece a un año.

## Valores de control

Resultados esperados en la [edición 8569667 del almacén](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/tree/8569667cf4f46fab640dba3f82a7b324ca7efaf7/sql). Los controles se refieren a esta edición y deben revisarse si se amplía el catálogo.

| Bloque | Cobertura | Comprobación |
| --- | --- | --- |
| 01 | Almacén completo | 319,592 eventos únicos, 7,297 con M ≥ 4.5, máxima 8.2 |
| 02 | Región de cotejo | 315,497 comparables, 74,927 cambios de día (23.75 %), 2,423 de mes y 205 de año |
| 03 | Cinco primeras entidades de referencia en la región | OAX 118,666 · GRO 54,854 · CHIS 45,676 · MICH 22,306 · BC 19,986 |
| 04 | Jalisco, año local 2017, almacén completo | 12 meses y 670 registros al sumar los recuentos |
| 05 | Septiembre local de 2017, región | 5,836 registros, 1,209 cambios de día y 28 cambios de mes |
| 06 | Septiembre UTC de 2017, región | 5,819 registros, 1,192 cambios de día y 11 cambios de mes |
| 07 | Magnitud por profundidad en el corte 05 | 21 combinaciones con registros. La suma de sus recuentos es 5,836 |

## Alcance y atribución

La región de cotejo incluye los puntos entre 14° y 33° N, 118° y 86° O, con magnitud y coordenadas disponibles. Incluye mar y territorios vecinos. La entidad corresponde al texto de referencia y puede diferir de la ubicación del epicentro. Las series reflejan cambios de cobertura instrumental y un último año parcial, hasta abril de 2025.

El almacén combina fecha local y hora UTC. La reconstrucción del día UTC usa `America/Mexico_City` desde 1996 y un desfase fijo de seis horas en fechas anteriores. La corrección histórica es una hipótesis de trabajo. Los cambios de año son también cambios de mes y día. Los tres recuentos se superponen.

El diseño multidimensional adapta el enfoque del [cubo de agua de CDMX de EcoTrace](https://github.com/gabrielhuav/DB-Coursework-2027-1/tree/main/proyectos/3CV2/ecotrace), presentado por Diana Valeria Casasola Ávalos en el equipo EcoTrace con Santiago Sánchez Rodríguez. Los datos provienen del [trabajo de AZCATL](https://doi.org/10.24275/AZC2026E1004). El análisis temporal sigue el [análisis de Adrián Damas y Samuel Hernández](https://github.com/Actronix09/fuentes-alternas/tree/55ba6aec3f0779d03185d4b89f0b429c825a5c97/sismos-usgs). Otros antecedentes sísmicos son el [visor OLAP de José Issac Ramírez González](https://github.com/zacksito6/Seismic_Data_Geosciences/commit/25e2290e272ec64453fffc2f36ac61d8acf583c5) y las [consultas de Valeria Elide Alonso Peña](https://github.com/ValeAlonso-star/practica1-bd/tree/1fb3e928c7314633b8aeb1935fb88c5425632584/practica9-12/3.4_Almacen_Sismos).
