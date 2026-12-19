\set ON_ERROR_STOP on
BEGIN;
\set QUIET on
\i /archivo/00-datawarehouse_tables.sql
\i /archivo/01-dim_zonas.sql
\i /archivo/02-dim_tiempo.sql
\i /archivo/03-dim_sismos.sql
\i /archivo/04-dim_economia.sql
\i /archivo/05-fact_impacto_sismos_imputed.sql
\set QUIET off
CREATE SCHEMA azcatl;
CREATE TABLE azcatl.entidades (sigla text PRIMARY KEY, clave text UNIQUE NOT NULL);
INSERT INTO azcatl.entidades VALUES
('AGS','01'),('BC','02'),('BCS','03'),('CAMP','04'),('COAH','05'),('COL','06'),
('CHIS','07'),('CHIH','08'),('CDMX','09'),('DGO','10'),('GTO','11'),('GRO','12'),
('HGO','13'),('JAL','14'),('MEX','15'),('MICH','16'),('MOR','17'),('NAY','18'),
('NL','19'),('OAX','20'),('PUE','21'),('QRO','22'),('QR','23'),('SLP','24'),
('SIN','25'),('SON','26'),('TAB','27'),('TAMS','28'),('TLAX','29'),('VER','30'),
('YUC','31'),('ZAC','32');
-- En esta edición el ordinal del tiempo coincide con el del evento.
-- El hecho histórico excluye registros y no puede ser la tabla de partida.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM fact_impacto_sismos_imputed WHERE id_tiempo <> id_sismo)
    OR EXISTS (SELECT 1 FROM dim_sismos s LEFT JOIN dim_tiempo t ON t.id_tiempo=s.id_sismo WHERE t.id_tiempo IS NULL)
  THEN RAISE EXCEPTION 'Revise la correspondencia evento-tiempo'; END IF;
END $$;
CREATE MATERIALIZED VIEW azcatl.eventos AS
SELECT s.id_sismo, t.fecha, t.hora_utc,
       CASE WHEN t.fecha IS NULL OR t.hora_utc IS NULL THEN NULL
            WHEN t.fecha < date '1996-01-01' THEN t.fecha + (t.hora_utc < time '06:00')::int
            ELSE t.fecha + (((t.fecha + t.hora_utc) AT TIME ZONE 'UTC' AT TIME ZONE 'America/Mexico_City')::date < t.fecha)::int
       END AS fecha_utc,
       s.magnitud, s.latitud, s.longitud, s.profundidad, s.referencia_de_localizacion,
       coalesce(e.clave, '') AS entidad
FROM dim_sismos s JOIN dim_tiempo t ON t.id_tiempo=s.id_sismo
LEFT JOIN azcatl.entidades e ON e.sigla=upper(btrim(substring(s.referencia_de_localizacion from '[^,]+$')));
CREATE UNIQUE INDEX ON azcatl.eventos (id_sismo);
CREATE INDEX ON azcatl.eventos (entidad,fecha,magnitud);
CREATE INDEX ON azcatl.eventos (fecha,magnitud);
ANALYZE azcatl.eventos;
COMMIT;
