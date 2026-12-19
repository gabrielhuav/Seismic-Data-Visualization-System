<?php
// El mismo formato de filas que genera scripts/export_catalog.py para Pages.
ini_set('display_errors', '0');
set_time_limit(180);
$db = pg_connect('connect_timeout=8');
if (!$db) {
    http_response_code(503);
    exit;
}
pg_query($db, 'BEGIN READ ONLY') or exit;
pg_query($db, "DECLARE catalogo NO SCROLL CURSOR FOR
    SELECT json_build_array(id_sismo, fecha, fecha_utc, hora_utc, magnitud,
                            latitud, longitud, profundidad, referencia_de_localizacion, entidad)
    FROM azcatl.eventos ORDER BY id_sismo") or exit;
header('Content-Type: application/octet-stream');
header('X-Catalogo: PostgreSQL');
header('Cache-Control: private, max-age=600');
$compressor = deflate_init(ZLIB_ENCODING_GZIP, ['level' => 4]);
do {
    $batch = pg_query($db, 'FETCH 2500 FROM catalogo') or exit;
    $count = pg_num_rows($batch);
    $lines = '';
    while ($row = pg_fetch_row($batch)) {
        $lines .= $row[0] . "\n";
    }
    echo deflate_add($compressor, $lines, $count ? ZLIB_NO_FLUSH : ZLIB_FINISH);
    pg_free_result($batch);
} while ($count > 0);
pg_query($db, 'COMMIT');
