-- Pruebas de regresión de la edición AZCATL 8569667.
-- Con psql usar -v ON_ERROR_STOP=1 para detectar errores desde un script.
DO $control$
DECLARE
  r record;
BEGIN
  SELECT count(*) AS filas, count(DISTINCT id_sismo) AS ids,
         count(*) FILTER (WHERE sigla = 'SIN ENTIDAD') AS sin_entidad,
         count(*) FILTER (WHERE sigla = 'JAL' AND anio_local = 2017) AS jalisco
  INTO r FROM azcatl.cubo_sismos;
  IF (r.filas, r.ids, r.sin_entidad, r.jalisco) IS DISTINCT FROM (319592::bigint, 319592::bigint, 3::bigint, 670::bigint)
  THEN RAISE EXCEPTION 'Falló el control de grano, cobertura o entidad. %', r; END IF;

  SELECT count(*) AS filas, sum(comparables) AS comparables, sum(cambio_dia) AS dias,
         sum(cambio_mes) AS meses, sum(cambio_anio) AS anios, sum(m45) AS m45
  INTO r FROM azcatl.cubo_sismos WHERE cobertura = 'Cotejo';
  IF (r.filas, r.comparables, r.dias, r.meses, r.anios, r.m45) IS DISTINCT FROM
     (315497::bigint, 315497::bigint, 74927::bigint, 2423::bigint, 205::bigint, 6369::bigint)
  THEN RAISE EXCEPTION 'Falló el control regional. %', r; END IF;

  SELECT count(*) FILTER (WHERE anio_local = 2017 AND mes_local = 9) AS locales,
         count(*) FILTER (WHERE anio_local = 2017 AND mes_local = 9 AND cambio_dia = 1) AS movidos,
         count(*) FILTER (WHERE anio_local = 2017 AND mes_local = 9 AND cambio_mes = 1) AS salen,
         count(*) FILTER (WHERE anio_utc = 2017 AND mes_utc = 9) AS en_utc,
         count(*) FILTER (WHERE anio_utc = 2017 AND mes_utc = 9 AND cambio_mes = 1) AS entran
  INTO r FROM azcatl.cubo_sismos WHERE cobertura = 'Cotejo';
  IF (r.locales, r.movidos, r.salen, r.en_utc, r.entran) IS DISTINCT FROM
     (5836::bigint, 1209::bigint, 28::bigint, 5819::bigint, 11::bigint)
  THEN RAISE EXCEPTION 'Falló el control de septiembre de 2017. %', r; END IF;
  RAISE NOTICE 'Controles de AZCATL superados.';
END;
$control$;
