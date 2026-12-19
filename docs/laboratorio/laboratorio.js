import { loadCatalog } from '../catalog.js';
import { axes, measures, defaults, makeDimensions, compute, auditCatalog, shift, drill, valueOf, csvLine } from './olap.js';

const $ = id => document.getElementById(id);
const esc = text => String(text ?? '').replace(/[&<>"']/g, c =>
  ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
const formatters = [0, 1, 2].map(n =>
  new Intl.NumberFormat('es-MX', { minimumFractionDigits: n, maximumFractionDigits:n }));
const number = (value, places = 0) => Number.isFinite(value) ? formatters[places].format(value) : '—';
const percent = (a, b) => b ? number(100 * a / b, 1) + ' %' : '—';
const precision = { count:0, strong:0, max:1, mean:2, km:2, days:0 };
const keys = Object.keys(defaults);
const pageSize = 12;
let events, dims, meta, audit, cube, storeKey;
let config = { ...defaults }, trail = [], saved = [], selectedCut = 0, page = 0;
let persistent = true, toastTimer;

function notify(message) {
  $('message').textContent = message;
  $('message').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('message').hidden = true; }, 3500);
}

function options(id, entries, all) {
  const sel = $(id);
  sel.replaceChildren();
  if (all) sel.add(new Option(all, ''));
  for (const [key, label] of entries) sel.add(new Option(label, key));
}

function describe(c) {
  const scope = c.scope === 'region' ? 'Región de cotejo' : 'Todo el almacén';
  const time = c.basis === 'date' ? 'Fecha local' : 'Fecha UTC';
  const period = c.start && c.start === c.end ? c.start :
    (c.start || meta.start.slice(0, 4)) + '–' + (c.end || meta.end.slice(0, 4));
  return [scope, time, period, dims.month.get(c.month), dims.state.get(c.state),
    c.mag && 'M ' + dims.mag.get(c.mag), c.depth && dims.depth.get(c.depth) + ' km',
    ['', 'Cambio de día', 'Cambio de mes', 'Cambio de año'][Number(c.shift)]]
    .filter(Boolean).join(' · ');
}

function navigate(id) {
  const target = $(id);
  target.scrollIntoView({block:'start'});
  target.focus({preventScroll:true});
}

function apply(next, remember = true) {
  if (remember && JSON.stringify(config) !== JSON.stringify(next)) {
    trail.push(config);
    if (trail.length > 30) trail.shift();
  }
  config = next;
  for (const key of keys) $(key).value = config[key];
  page = 0;
  $('back').hidden = !trail.length;
  cube = compute(events, config, dims);
  const t = cube.total;
  $('scopeHelp').textContent = config.scope === 'all'
    ? number(meta.events) + ' registros del almacén antes de filtrar.'
    : '14°–33° N y 118°–86° O. Solo sismos con magnitud y coordenadas válidas.';
  $('selection').textContent = describe(config);
  $('total').textContent = number(t.count);
  $('strong').textContent = number(t.strong);
  $('max').textContent = number(t.max, 1);
  $('meanDepth').textContent = number(valueOf(t, 'km'), 2);
  $('coverage').textContent = t.count
    ? 'Del total seleccionado, ' + number(t.days) + ' cambian de fecha al pasar a UTC (' + percent(t.days, t.comparisons) + ').'
    : 'No hay sismos con estos filtros. Amplía el intervalo o restablece la selección.';
  for (const id of ['csvMatrix','csvRows','save','openSave']) $(id).disabled = !t.count;
  drawAnnual();
  drawMatrix();
  drawComparison();
  drawRows();
  drawAudit();
}

function change(key) {
  const next = { ...config, [key]:$(key).value };
  if (next.row === next.col) {
    if (key === 'row') next.col = config.row;
    else next.row = config.col;
  }
  if (next.start && next.end && next.start > next.end) {
    if (key === 'start') next.end = next.start;
    else next.start = next.end;
  }
  apply(next);
}

function drawAnnual() {
  const byYear = cube.annual;
  $('chart').hidden = !byYear.size;
  if (!byYear.size) return;
  const years = Array.from(byYear.keys()).map(Number);
  const start = Math.min(...years);
  const end = Math.max(...years);
  const max = Math.max(...byYear.values());
  const series = [];
  const hint = 'Elige una barra para filtrar';
  $('hoverValue').textContent = hint;
  for (let y = start; y <= end; y++) {
    const n = byYear.get(String(y)) || 0;
    const title = y + ' · ' + number(n) + (n === 1 ? ' sismo' : ' sismos');
    series.push('<button type="button" data-year="' + y + '" title="' + title + '" aria-label="' + title +
      '" tabindex="' + (y === end ? '0' : '-1') + '"' + (n ? '' : ' disabled') +
      '><span style="height:' + (n ? Math.max(.7, n * 100 / max) : 0) + '%"></span></button>');
  }
  const chart = $('bars');
  chart.innerHTML = series.join('');
  const enabled = Array.from(chart.querySelectorAll('button:not(:disabled)'));
  const ticks = new Set([start]);
  if (end - start >= 6) {
    for (let i = 1; i <= 3; i++) ticks.add(Math.round(start + (end - start) * i / 4));
  }
  ticks.add(end);
  $('ticks').className = start === end ? 'single' : '';
  $('ticks').innerHTML = Array.from(ticks, y => '<span>' + y + '</span>').join('');
  chart.onmouseover = chart.onfocusin = e => {
    $('hoverValue').textContent = e.target.closest('button')?.title || hint;
  };
  chart.onmouseleave = chart.onfocusout = () => { $('hoverValue').textContent = hint; };
  chart.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const i = enabled.indexOf(e.target);
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : i + (e.key === 'ArrowRight' ? 1 : -1);
    if (!enabled[j]) return;
    enabled[i].tabIndex = -1;
    enabled[j].tabIndex = 0;
    enabled[j].focus();
  };
  chart.onclick = e => {
    const year = e.target.closest('button')?.dataset.year;
    if (!year) return;
    apply({ ...config, start:year, end:year, row:'month', col:'mag' });
    navigate('cubo');
  };
}

function drawMatrix() {
  const {row, col, measure} = config;
  const {rowKeys, colKeys, cells, rows, cols, total} = cube;
  const box = $('matrix');
  box.scrollTop = box.scrollLeft = 0;
  $('scale').textContent = '';
  $('matrixHint').textContent = total.count ? 'Elige una celda o un encabezado para desglosar.' : 'Sin resultados';
  if (!total.count) {
    box.innerHTML = '<p class="empty">Prueba con otros filtros.</p>';
    return;
  }
  const fmt = value => number(value, precision[measure]);
  const label = (key, v) => dims[key].get(v);
  let lo = measure === 'count' ? 0 : Infinity, hi = -Infinity;
  for (const line of cells.values()) {
    for (const stats of line.values()) {
      const val = valueOf(stats, measure);
      if (val === null) continue;
      lo = Math.min(lo, val);
      hi = Math.max(hi, val);
    }
  }
  if (Number.isFinite(hi)) {
    $('scale').innerHTML = lo === hi ? 'Valor único · ' + fmt(hi)
      : '<span>' + fmt(lo) + '</span><i></i><span>' + fmt(hi) + '</span>';
  }
  function heading(r, c) {
    const axis = r ? row : col;
    const name = esc(label(axis, r || c));
    return '<button type="button" tabindex="-1" data-r="' + (r || '') + '" data-c="' + (c || '') +
      '" title="' + name + '" aria-label="Filtrar ' + axes[axis] + ' por ' + name + '">' + name + '</button>';
  }
  function cell(r, c) {
    const stats = cells.get(r).get(c);
    if (!stats) return '<td>—</td>';
    const val = valueOf(stats, measure);
    const fraction = val === null ? 0 : hi === lo ? .65 : (val - lo) / (hi - lo);
    const rgb = [237 - 236*fraction, 247 - 146*fraction, 245 - 153*fraction].map(Math.round);
    const ink = fraction >= .8 ? 'white' : fraction > .65 ? 'black' : '#0c2a35';
    const title = esc(label(row, r) + ' · ' + label(col, c) + ' · ' + measures[measure] + ' ' +
      fmt(val) + (measure === 'count' ? '' : ' · ' + number(stats.count) + ' sismos'));
    return '<td><button type="button" tabindex="-1" class="entry" data-r="' + r + '" data-c="' + c +
      '" title="' + title + '" aria-label="' + title + '" style="--cell:rgb(' + rgb.join(',') +
      ');--cellInk:' + ink + '">' + fmt(val) + '</button></td>';
  }
  const summary = stats => '<span class="cell-label">' + fmt(valueOf(stats, measure)) + '</span>';
  const aggregate = measure === 'count' ? 'Total' : (measure === 'max' ? 'Máx.' : 'Media');
  const html = ['<table class="matrix" aria-label="' + esc(measures[measure]) + ' por ' + axes[row] + ' y ' +
    axes[col] + '"><thead><tr><th scope="col"><span class="cell-label">' + axes[row] + '</span></th>'];
  for (const c of colKeys) html.push('<th scope="col">' + heading('', c) + '</th>');
  html.push('<th scope="col"><span class="cell-label">' + aggregate + '</span></th></tr></thead><tbody>');
  for (const r of rowKeys) {
    html.push('<tr><th scope="row">' + heading(r,'') + '</th>');
    for (const c of colKeys) html.push(cell(r,c));
    html.push('<td>' + summary(rows.get(r)) + '</td></tr>');
  }
  html.push('</tbody><tfoot><tr><th scope="row"><span class="cell-label">' + aggregate + '</span></th>');
  for (const c of colKeys) html.push('<td>' + summary(cols.get(c)) + '</td>');
  html.push('<td><b>' + summary(total) + '</b></td></tr></tfoot></table>');
  box.innerHTML = html.join('');
  box.querySelector('button').tabIndex = 0;
}

// Keep the full matrix reachable with a single tab stop. Empty intersections
// and the totals are read-only, so arrow keys jump to the next available value.
function moveInMatrix(event) {
  const delta = { ArrowLeft:[0,-1], ArrowRight:[0,1], ArrowDown:[1,0], ArrowUp:[-1,0] }[event.key];
  const button = event.target.closest('button[data-r]');
  if (!delta || !button) return;
  event.preventDefault();
  const cell = button.closest('td,th');
  const table = cell.closest('table');
  let r = cell.parentElement.rowIndex, c = cell.cellIndex;
  while (true) {
    r += delta[0];
    c += delta[1];
    const target = table.rows[r]?.cells[c];
    if (!target) return;
    const next = target.querySelector('button');
    if (!next) continue;
    button.tabIndex = -1;
    next.tabIndex = 0;
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest',inline:'nearest'});
    return;
  }
}

function drawRows() {
  const rows = cube.selected;
  const first = page * pageSize;
  $('rows').innerHTML = rows.slice(first, first + pageSize).map(e => {
    const state = dims.state.get(e.state || '?') || 'Sin entidad';
    return '<tr><td>' + esc(e.id) + '</td><td>' + esc(e.date) + '</td><td class="' +
      (shift(e) > 0 ? 'changed' : '') + '">' + esc(e.utc) + ' ' + esc(e.time) + '</td><td>' +
      number(e.mag, 1) + '</td><td>' + number(e.depth, 2) + '</td><td>' + esc(state) + '<small>' +
      esc(e.ref) + '</small></td></tr>';
  }).join('');
  $('range').textContent = rows.length
    ? number(first + 1) + '–' + number(Math.min(first + pageSize, rows.length)) + ' de ' + number(rows.length)
    : 'Sin registros';
  $('next').disabled = first + pageSize >= rows.length;
  $('prev').disabled = !first;
}

function drawAudit() {
  const list = [['Región de cotejo',audit.complete], ['Septiembre 2017 · local', audit.subset],
    ['Septiembre 2017 · UTC', audit.subsetUtc], ['Selección actual',cube.total]];
  $('audits').innerHTML = list.map(([name,t]) =>
    '<tr><td>' + name + '</td><td>' + number(t.comparisons) + '</td><td>' + number(t.days) +
    '</td><td>' + percent(t.days,t.comparisons) + '</td><td>' + number(t.months) +
    '</td><td>' + number(t.years) + '</td></tr>').join('');
  const t = audit.subset;
  $('sept').textContent = 'En la región, ' + number(t.days) + ' de ' + number(t.count) +
    ' registros locales cambian de día. Al agrupar por UTC, ' + number(t.months) +
    ' pasan a octubre y ' + number(audit.subsetUtc.months) + ' llegan de agosto. Septiembre queda con ' +
    number(audit.subsetUtc.count) + ' sismos. El cotejo externo buscó coincidencias únicas de hora, magnitud, latitud, longitud y profundidad en el SSN con UTC nativa, entre el 24 de julio y el 2 de octubre de 2017.';
}

function validConfig(c) {
  return c && typeof c === 'object' && c.row !== c.col && keys.every(key =>
    Array.from($(key).options).some(o => o.value === c[key]));
}

function loadSaved() {
  storeKey = 'azcatl.cortes.v1.' + meta.sha256;
  try {
    const stored = JSON.parse(localStorage.getItem(storeKey) || '[]');
    if (Array.isArray(stored)) saved = stored.filter(s => typeof s?.name === 'string' && validConfig(s.config))
      .slice(0,12).map(s => ({name:s.name.slice(0,64),config:s.config}));
  } catch { persistent = false; }
}

function persist() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(saved.map(s => ({name:s.name, config:s.config}))));
    persistent = true;
  } catch { persistent = false; }
}

function drawComparison() {
  $('storage').textContent = (persistent
    ? 'Los cortes se guardan en este navegador para esta versión del catálogo.'
    : 'El almacenamiento local está desactivado. Los cortes duran hasta cerrar o recargar la página.') +
    (saved.length ? ' La diferencia es la selección actual menos el corte guardado.' :
      ' Guarda una selección y cambia los filtros para ver las diferencias.');
  const panel = $('comparison');
  if (!saved.length) {
    panel.replaceChildren();
    return;
  }
  const chosen = saved[selectedCut];
  chosen.total ??= compute(events, chosen.config, dims).total;
  const indicators = ['count', 'strong', 'max', 'mean', 'km', 'days'];
  function statsRow(name, stats, base) {
    const cols = indicators.map(key => {
      const v = valueOf(stats, key), previous = base ? valueOf(base, key) : 0;
      if (v === null || previous === null) return '<td>—</td>';
      const diff = Number((v - previous).toFixed(precision[key]));
      return '<td>' + (base && diff > 0 ? '+' : '') + number(diff || 0, precision[key]) + '</td>';
    });
    return '<tr><td>' + name + '</td>' + cols.join('') + '</tr>';
  }
  panel.innerHTML =
    '<div class="saved-select"><label>Corte de referencia<select id="saved"></select></label>' +
    '<button class="plain" type="button" id="restore">Aplicar filtros</button>' +
    '<button class="text" type="button" id="remove">Eliminar</button></div>' +
    '<p>' + esc(describe(chosen.config)) + '</p>' +
    '<div class="scroll" tabindex="0" role="region" aria-label="Diferencias entre cortes"><table class="lines">' +
    '<thead><tr><th>Corte</th><th>Sismos</th><th>M ≥ 4.5</th><th>M máx.</th><th>M media</th><th>Prof. media (km)</th><th>Cambios de día</th></tr></thead><tbody>' +
    statsRow('Guardado', chosen.total) + statsRow('Actual', cube.total) +
    statsRow('Diferencia', cube.total, chosen.total) + '</tbody></table></div>';
  options('saved', saved.map((s, i) => [String(i),s.name]));
  $('saved').value = String(selectedCut);
  $('saved').onchange = e => {
    selectedCut = Number(e.target.value);
    drawComparison();
    $('saved').focus({preventScroll:true});
  };
  $('restore').onclick = () => { apply({ ...chosen.config }); navigate('cubo'); };
  $('remove').onclick = () => {
    if (!confirm('¿Eliminar el corte «' + chosen.name + '» de este navegador?')) return;
    saved.splice(selectedCut,1);
    selectedCut = 0;
    persist();
    drawComparison();
    $('comparar').focus({preventScroll:true});
  };
}

function saveDialog() {
  if (saved.length >= 12) {
    notify('Ya hay doce cortes guardados. Elimina uno para añadir otro.');
    navigate('comparar');
    return;
  }
  $('summary').textContent = describe(config) + ' · ' + number(cube.total.count) + ' sismos';
  $('name').setCustomValidity('');
  $('name').value = 'Corte ' + (saved.length + 1) + ' · ' + number(cube.total.count) + ' sismos';
  $('saveDialog').showModal();
  $('name').select();
}

function exportFile(type) {
  const chunks = ['\uFEFF'];
  let chunk = '';
  const add = fields => {
    chunk += csvLine(fields);
    if (chunk.length > 1024 * 512) {
      chunks.push(chunk);
      chunk = '';
    }
  };
  if (type === 'matriz') {
    const {row, col, measure} = config;
    const names = cube.colKeys.map(c => axes[col] + ' ' + dims[col].get(c));
    const aggregate = measure === 'count' ? 'Total' : measure === 'max' ? 'Máximo' : 'Media';
    const filters = describe(config), measureTitle = measures[measure];
    const value = stats => {
      const val = valueOf(stats, measure);
      return val === null ? null : Number(val.toFixed(6));
    };
    add(['Corte','Medida',axes[row], ...names, aggregate]);
    for (const r of cube.rowKeys) {
      add([filters,measureTitle,dims[row].get(r),
        ...cube.colKeys.map(c => value(cube.cells.get(r).get(c))), value(cube.rows.get(r))]);
    }
    add([filters,measureTitle,aggregate,...cube.colKeys.map(c => value(cube.cols.get(c))),value(cube.total)]);
  } else {
    add(['id_sismo','fecha_local','fecha_utc_reconstruida','hora_utc','magnitud','latitud','longitud',
      'profundidad_km','codigo_entidad','entidad','referencia','cambio_dia','cambio_mes','cambio_anio']);
    for (const e of cube.selected) {
      const s = shift(e);
      add([e.id, e.date, e.utc, e.time, e.mag, e.lat, e.lon, e.depth, e.state, dims.state.get(e.state || '?'),
        e.ref, ...[1,2,3].map(n => s < 0 ? null : Number(s >= n))]);
    }
  }
  chunks.push(chunk);
  const url = URL.createObjectURL(new Blob(chunks, {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = ['azcatl',type,config.basis === 'date' ? 'local' : 'utc',cube.total.count].join('-') + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function wire() {
  $('showFilters').onclick = event => {
    const button = event.currentTarget;
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Ocultar filtros −' : 'Mostrar filtros +';
  };
  const years = Array.from(dims.year).filter(([key]) => key !== '?');
  options('start', years, 'Inicio');
  options('end', years, 'Fin');
  options('month', Array.from(dims.month).filter(([key]) => key !== '?'), 'Todos');
  options('state', dims.state, 'Todas');
  options('mag', dims.mag, 'Todas');
  options('depth', dims.depth, 'Todas');
  options('row', Object.entries(axes));
  options('col', Object.entries(axes));
  options('measure', Object.entries(measures));
  for (const key of keys) $(key).onchange = () => change(key);
  $('swap').onclick = () => apply({ ...config, row:config.col, col:config.row });
  $('reset').onclick = () => { trail = []; apply({ ...defaults }, false); };
  $('back').onclick = () => {
    if (!trail.length) return;
    apply(trail.pop(),false);
    navigate('matrixTitle');
  };
  $('matrix').onkeydown = moveInMatrix;
  $('matrix').onclick = e => {
    const button = e.target.closest('button[data-r]');
    if (!button) return;
    const next = drill(config, button.dataset.r, button.dataset.c);
    if (JSON.stringify(config) === JSON.stringify(next)) {
      navigate('registros');
      return;
    }
    apply(next);
    navigate(cube.total.count <= pageSize ? 'registros' : 'cubo');
  };
  $('next').onclick = () => { page++; drawRows(); };
  $('prev').onclick = () => { page--; drawRows(); };
  $('goSept').onclick = () => {
    apply({ ...defaults, start:'2017', end:'2017', month:'09', row:'state', col:'mag' });
    navigate('cubo');
  };
  $('goChanged').onclick = () => {
    apply({ ...defaults, shift:'1' });
    navigate('registros');
    notify('Se aplicó el filtro de cambio de día en la región de cotejo.');
  };
  $('save').onclick = $('openSave').onclick = saveDialog;
  $('cancel').onclick = () => $('saveDialog').close();
  $('name').oninput = () => $('name').setCustomValidity('');
  $('saveForm').onsubmit = e => {
    e.preventDefault();
    const name = $('name').value.trim();
    if (!name || saved.some(c => c.name === name)) {
      $('name').setCustomValidity('Usa un nombre diferente para este corte.');
      $('name').reportValidity();
      return;
    }
    saved.unshift({name, config:{...config}, total:cube.total});
    selectedCut = 0;
    persist();
    $('saveDialog').close();
    drawComparison();
    navigate('comparar');
    notify(persistent ? 'Corte guardado en este navegador.' : 'Corte guardado para esta sesión.');
  };
  $('csvRows').onclick = () => exportFile('registros');
  $('csvMatrix').onclick = () => exportFile('matriz');
}

async function initialize() {
  const progress = $('loading').querySelector('progress');
  const data = await loadCatalog(ratio => { progress.value = ratio; });
  ({events, meta} = data);
  dims = makeDimensions(events, data.states);
  audit = auditCatalog(events);
  wire();
  loadSaved();
  apply({ ...defaults }, false);
  $('loading').hidden = true;
  $('workspace').hidden = false;
  const id = location.hash.slice(1);
  if (['cubo','comparar','registros','auditoria','fuentes'].includes(id)) navigate(id);
}

initialize().catch(error => {
  console.error(error);
  $('status').textContent = 'No se pudo cargar el catálogo. Comprueba la conexión y abre el sitio a través de un servidor web.';
  $('loading').querySelector('progress').hidden = true;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Reintentar';
  retry.className = 'primary';
  retry.onclick = () => location.reload();
  $('loading').append(retry);
});
