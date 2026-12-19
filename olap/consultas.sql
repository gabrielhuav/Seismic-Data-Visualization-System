-- Cada consulta reproduce las celdas de la sección homónima en consultas.mdx.
-- 01. Totales del catálogo.
SELECT count(id_sismo) AS sismos,
       sum(m45) AS m45, max(magnitud) AS magnitud_maxima,
       avg(magnitud) AS magnitud_media, avg(profundidad) AS profundidad_media
FROM azcatl.cubo_sismos;

-- 02. Desplazamientos de fecha dentro de la región de cotejo.
SELECT count(id_sismo) AS sismos, sum(comparables) AS comparables,
       sum(cambio_dia) AS dias, sum(cambio_mes) AS meses, sum(cambio_anio) AS anios,
       sum(cambio_dia)::numeric / NULLIF(sum(comparables), 0) AS fraccion_dia
FROM azcatl.cubo_sismos
WHERE cobertura = 'Cotejo';

-- 03. Las cinco entidades de referencia con más registros en la región.
SELECT sigla, count(id_sismo) AS sismos
FROM azcatl.cubo_sismos
WHERE cobertura = 'Cotejo'
GROUP BY sigla
ORDER BY sismos DESC, sigla
LIMIT 5;

-- 04. Meses locales de 2017 para Jalisco, sin filtro regional.
SELECT mes_local, count(id_sismo) AS sismos, avg(magnitud) AS magnitud_media,
       max(magnitud) AS magnitud_maxima
FROM azcatl.cubo_sismos
WHERE sigla = 'JAL' AND anio_local = 2017
GROUP BY mes_local
ORDER BY mes_local;

-- 05. Septiembre local de 2017.
SELECT count(id_sismo) AS sismos, sum(cambio_dia) AS dias, sum(cambio_mes) AS meses
FROM azcatl.cubo_sismos
WHERE cobertura = 'Cotejo' AND anio_local = 2017 AND mes_local = 9;

-- 06. Septiembre de 2017 con la fecha UTC reconstruida.
SELECT count(id_sismo) AS sismos, sum(cambio_dia) AS dias, sum(cambio_mes) AS meses
FROM azcatl.cubo_sismos
WHERE cobertura = 'Cotejo' AND anio_utc = 2017 AND mes_utc = 9;

-- 07. Celdas no vacías de la matriz de magnitud por profundidad, septiembre local.
SELECT banda_magnitud, banda_profundidad, count(id_sismo) AS sismos
FROM azcatl.cubo_sismos
WHERE cobertura = 'Cotejo' AND anio_local = 2017 AND mes_local = 9
GROUP BY banda_magnitud, banda_profundidad
ORDER BY banda_magnitud, banda_profundidad;
