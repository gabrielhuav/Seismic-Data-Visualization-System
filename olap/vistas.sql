-- PostgreSQL 17. Aplicar después de api/init.sql. Una fila por id_sismo.
-- Las fechas provienen de la vista materializada, sin reinterpretar la zona del servidor.
CREATE OR REPLACE VIEW azcatl.cubo_sismos AS
SELECT e.id_sismo,
       e.fecha AS fecha_local,
       e.fecha_utc,
       EXTRACT(YEAR  FROM e.fecha)::int AS anio_local,
       EXTRACT(MONTH FROM e.fecha)::int AS mes_local,
       EXTRACT(DAY   FROM e.fecha)::int AS dia_local,
       EXTRACT(YEAR  FROM e.fecha_utc)::int AS anio_utc,
       EXTRACT(MONTH FROM e.fecha_utc)::int AS mes_utc,
       EXTRACT(DAY   FROM e.fecha_utc)::int AS dia_utc,
       COALESCE(NULLIF(e.entidad, ''), '00') AS clave_entidad,
       COALESCE(d.sigla, 'SIN ENTIDAD') AS sigla,
       CASE WHEN e.magnitud IS NOT NULL AND e.latitud BETWEEN 14 AND 33
                  AND e.longitud BETWEEN -118 AND -86 THEN 'Cotejo'
            ELSE 'Resto' END AS cobertura,
       CASE WHEN e.magnitud IS NULL THEN 'Sin dato'
            WHEN e.magnitud < 3 THEN '<3'
            WHEN e.magnitud < 4 THEN '3 a <4'
            WHEN e.magnitud < 4.5 THEN '4 a <4.5'
            WHEN e.magnitud < 5 THEN '4.5 a <5'
            WHEN e.magnitud < 6 THEN '5 a <6'
            WHEN e.magnitud < 7 THEN '6 a <7'
            ELSE '>=7' END AS banda_magnitud,
       CASE WHEN e.profundidad IS NULL THEN 'Sin dato'
            WHEN e.profundidad < 0 THEN '<0'
            WHEN e.profundidad < 10 THEN '0 a <10'
            WHEN e.profundidad < 30 THEN '10 a <30'
            WHEN e.profundidad < 70 THEN '30 a <70'
            WHEN e.profundidad < 300 THEN '70 a <300'
            ELSE '>=300' END AS banda_profundidad,
       e.magnitud,
       e.profundidad,
       CASE WHEN e.magnitud >= 4.5 THEN 1 ELSE 0 END AS m45,
       (e.fecha IS NOT NULL AND e.fecha_utc IS NOT NULL)::int AS comparables,
       (e.fecha <> e.fecha_utc)::int AS cambio_dia,
       (date_trunc('month', e.fecha::timestamp) <> date_trunc('month', e.fecha_utc::timestamp))::int AS cambio_mes,
       (EXTRACT(YEAR FROM e.fecha) <> EXTRACT(YEAR FROM e.fecha_utc))::int AS cambio_anio
FROM azcatl.eventos e
LEFT JOIN azcatl.entidades d ON e.entidad = d.clave;
