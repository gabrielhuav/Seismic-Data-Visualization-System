# Reproducción de las figuras 3 y 4 de AZCATL

Los **47 eventos de la figura 4** se reproducen al seleccionar 2017 y magnitud mínima 5 en el [reporte original](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667cf4f46fab640dba3f82a7b324ca7efaf7/src/std.php#L278-L319). El texto y el pie de la [figura publicada](https://doi.org/10.24275/AZC2026E1004) mencionan Jalisco. La consulta agrupa siete entidades y carece de filtro estatal. La coincidencia de las cifras permite reconstruir el corte, aunque la captura no conserva la solicitud enviada al servidor.

## Reproducción

Desde la raíz del repositorio, ejecuta `python scripts/figura_4.py` con Python 3 y la biblioteca estándar. El [script](../../scripts/figura_4.py) lee los [volcados SQL de la revisión 8569667](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/tree/8569667cf4f46fab640dba3f82a7b324ca7efaf7/sql), genera [las 47 filas ordenadas por identificador](figura-4.csv) en UTF-8 e imprime los controles. Admite `--sql` para indicar el directorio de datos y `--output` para elegir el archivo de salida.

Esta consulta PostgreSQL reproduce el CSV. Usa la fecha guardada en el almacén y la clave temporal del hecho. El orden por identificador facilita la comparación entre ejecuciones.

```sql
SELECT s.id_sismo, t.fecha AS fecha_local, s.magnitud, s.latitud, s.longitud,
       s.profundidad AS profundidad_km,
       COALESCE(f.poblacion_afectada, 0) AS poblacion_archivada,
       COALESCE(f.impacto_economico, 0) AS impacto_economico,
       s.referencia_de_localizacion AS referencia
FROM dim_sismos s
JOIN fact_impacto_sismos_imputed f ON f.id_sismo = s.id_sismo
JOIN dim_tiempo t ON t.id_tiempo = f.id_tiempo
WHERE t.anio = 2017 AND s.magnitud >= 5
ORDER BY s.id_sismo;
```

## Figura 4. Alcance y discrepancias

- **Cobertura.** El catálogo completo contiene 83 sismos de magnitud ≥ 5 en 2017. La unión con los hechos de impacto conserva 47 identificadores únicos. Oaxaca aporta 34, Guerrero 7, Colima 2 y Baja California Sur, Jalisco, Puebla y Sinaloa uno cada uno. En Jalisco hay 670 registros en 2017 sin umbral de magnitud.
- **Meses.** Los recuentos de enero a diciembre son 1, 1, 2, 0, 5, 1, 0, 1, 28, 3, 3 y 2.
- **Mayor impacto.** El PHP selecciona el máximo de `impacto_economico` (10,854,723.374). Corresponde al evento 101260 de magnitud 5.6 del 3 de noviembre de 2017, a 214 km al suroeste de Cihuatlán, Jalisco. La magnitud máxima del corte es 7.1 en Puebla.
- **Población.** La captura muestra 5,497,428. El [acumulador del PHP](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667cf4f46fab640dba3f82a7b324ca7efaf7/src/std.php#L310-L318) suma **185,497,428**. En las 47 filas, `poblacion_afectada` coincide con el total de la entidad en `dim_zonas`. La suma repite habitantes cuando hay varios eventos por entidad y no estima personas afectadas únicas. El valor impreso en la figura queda sin reproducir.

El [histograma original](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667cf4f46fab640dba3f82a7b324ca7efaf7/src/std.php#L673-L702) usa `Object.values`. JavaScript enumera primero las claves enteras (5, 6, 7, 8) y después las restantes (5.5, 6.5, 7.5). Las etiquetas avanzan de 0.5 en 0.5. Al asociar cada barra a su intervalo, siete eventos pasan de la etiqueta 7.0 al intervalo de 5.5 a menos de 6.

| Límite inferior incluido | 5.0 | 5.5 | 6.0 | 6.5 | 7.0 | 7.5 | 8.0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Barras del reporte original | 38 | 1 | 1 | 0 | 7 | 0 | 0 |
| Frecuencias por intervalo de 0.5 | 38 | 7 | 1 | 0 | 1 | 0 | 0 |

## Figura 3. Límite del mapa

En 2024, con magnitud mínima 2 y sin día específico, hay **28,320** candidatos. El [mapa original](https://github.com/gabrielhuav/Seismic-Data-Visualization-System/blob/8569667cf4f46fab640dba3f82a7b324ca7efaf7/src/sismos.php#L67-L81) ordena por magnitud descendente y muestra hasta 500. El máximo es 6.3 y la posición 500 corresponde a magnitud 4.2. El SQL original deja sin resolver el orden de los empates.

```sql
SELECT s.id_sismo, t.fecha, s.magnitud, count(*) OVER () AS candidatos
FROM dim_sismos s
JOIN dim_tiempo t ON t.id_tiempo = s.id_sismo
WHERE EXTRACT(YEAR FROM t.fecha) = 2024 AND s.magnitud >= 2
ORDER BY s.magnitud DESC
LIMIT 500;
```
