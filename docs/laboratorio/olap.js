// Each catalog row contributes once. Row and column totals accumulate the underlying
// measurements, so their means are weighted by the number of non-null observations.
export const axes = {
  year: 'Año', month: 'Mes', state: 'Entidad', mag: 'Magnitud', depth: 'Profundidad'
};
export const measures = {
  count: 'Número de sismos', mean: 'Magnitud media', max: 'Magnitud máxima', km: 'Profundidad media (km)'
};
export const defaults = {
  basis: 'date', scope: 'region', start: '', end: '', month: '', state: '',
  mag: '', depth: '', shift: '', row: 'year', col: 'month', measure: 'count'
};
const MISSING = '?';
const bins = {
  mag: [3, 4, 4.5, 5, 6, 7],
  depth: [0, 10, 30, 70, 300]
};
const monthNames = 'Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' ');

export function makeDimensions(events, states) {
  const years = new Set();
  for (const event of events) {
    if (event.date) years.add(event.date.slice(0, 4));
    if (event.utc) years.add(event.utc.slice(0, 4));
  }
  const ranges = key => {
    const limits = bins[key];
    const labels = limits.map((upper, i) => (i ? limits[i - 1] + ' a ' : '') + '<' + upper);
    labels.push('≥' + limits.at(-1));
    return new Map([...labels.map((value, i) => [String(i), value]), [MISSING, 'Sin dato']]);
  };
  return {
    year: new Map([...Array.from(years).sort().map(s => [s, s]), [MISSING, 'Sin fecha']]),
    month: new Map([...monthNames.map((s, i) => [String(i + 1).padStart(2, '0'), s]), [MISSING, 'Sin fecha']]),
    state: new Map([...states.slice().sort((a,b) => a.name.localeCompare(b.name, 'es'))
      .map(s => [String(s.id).padStart(2, '0'), s.name]), [MISSING, 'Sin entidad']]),
    mag: ranges('mag'), depth: ranges('depth')
  };
}

function bin(value, limits) {
  if (!Number.isFinite(value)) return MISSING;
  let i = 0;
  while (i < limits.length && value >= limits[i]) i++;
  return String(i);
}

export function member(event, axis, basis) {
  const date = event[basis];
  switch (axis) {
    case 'year': return date ? date.slice(0, 4) : MISSING;
    case 'month': return date ? date.slice(5, 7) : MISSING;
    case 'state': return event.state ? String(event.state).padStart(2, '0') : MISSING;
    case 'mag': return bin(event.mag, bins.mag);
    case 'depth': return bin(event.depth, bins.depth);
  }
}

export function region(event) {
  return Number.isFinite(event.mag) && Number.isFinite(event.lat) && Number.isFinite(event.lon)
    && event.lat >= 14 && event.lat <= 33 && event.lon >= -118 && event.lon <= -86;
}

export function shift(event) {
  if (!event.date || !event.utc) return -1;
  if (event.date === event.utc) return 0;
  if (event.date.slice(0, 7) === event.utc.slice(0, 7)) return 1;
  if (event.date.slice(0, 4) === event.utc.slice(0, 4)) return 2;
  return 3;
}

export function accepts(event, config) {
  if (config.scope === 'region' && !region(event)) return false;
  if (config.start || config.end) {
    const year = member(event, 'year', config.basis);
    if (year === MISSING || (config.start && year < config.start) || (config.end && year > config.end)) return false;
  }
  if (config.month && member(event,'month',config.basis) !== config.month) return false;
  if (config.state && member(event,'state',config.basis) !== config.state) return false;
  if (config.mag && member(event,'mag',config.basis) !== config.mag) return false;
  if (config.depth && member(event,'depth',config.basis) !== config.depth) return false;
  if (config.shift && shift(event) < Number(config.shift)) return false;
  return true;
}

function newStats() {
  return { count: 0, magCount: 0, magSum: 0, max: null, kmCount: 0, kmSum: 0, strong: 0,
    comparisons: 0, days: 0, months: 0, years: 0 };
}

function increment(stats, event) {
  stats.count++;
  if (Number.isFinite(event.mag)) {
    stats.magCount++;
    stats.magSum += event.mag;
    if (stats.max === null || event.mag > stats.max) stats.max = event.mag;
    if (event.mag >= 4.5) stats.strong++;
  }
  if (Number.isFinite(event.depth)) {
    stats.kmCount++;
    stats.kmSum += event.depth;
  }
}

function track(stats, event) {
  increment(stats, event);
  const change = shift(event);
  if (change >= 0) stats.comparisons++;
  if (change >= 1) stats.days++;
  if (change >= 2) stats.months++;
  if (change >= 3) stats.years++;
}

export function auditCatalog(events) {
  const complete = newStats(), subset = newStats(), subsetUtc = newStats();
  for (const event of events) {
    if (!region(event)) continue;
    track(complete, event);
    if (event.date?.startsWith('2017-09')) track(subset, event);
    if (event.utc?.startsWith('2017-09')) track(subsetUtc, event);
  }
  return { complete, subset, subsetUtc };
}

export function valueOf(stats, key) {
  if (!stats?.count) return key === 'count' ? 0 : null;
  if (key === 'mean') return stats.magCount ? stats.magSum / stats.magCount : null;
  if (key === 'km') return stats.kmCount ? stats.kmSum / stats.kmCount : null;
  return stats[key];
}

function getStats(map, key) {
  let stats = map.get(key);
  if (!stats) {
    stats = newStats();
    map.set(key, stats);
  }
  return stats;
}

export function compute(events, config, dims) {
  const rows = new Map(), cols = new Map(), cells = new Map(), total = newStats();
  const selected = [], annual = new Map();
  for (const event of events) {
    if (!accepts(event, config)) continue;
    selected.push(event);
    const row = member(event, config.row, config.basis);
    const col = member(event, config.col, config.basis);
    const year = member(event, 'year', config.basis);
    track(total, event);
    if (year !== MISSING) annual.set(year, (annual.get(year) || 0) + 1);
    increment(getStats(rows, row), event);
    increment(getStats(cols, col), event);
    let line = cells.get(row);
    if (!line) {
      line = new Map();
      cells.set(row, line);
    }
    increment(getStats(line, col), event);
  }
  const ordered = (axis, keys, descending) => {
    const items = Array.from(dims[axis].keys()).filter(key => keys.has(key));
    if (axis === 'year' && descending) items.reverse();
    return items;
  };
  const rowKeys = ordered(config.row, rows, true);
  const colKeys = ordered(config.col, cols, false);
  return { selected, total, rows, cols, cells, rowKeys, colKeys, annual };
}

// When both coordinates are fixed, descend to the most informative remaining axes.
export function drill(config, row, col) {
  const next = { ...config };
  function pin(axis, value) {
    if (!value) return;
    if (axis === 'year') next.start = next.end = value;
    else next[axis] = value;
  }
  pin(config.row, row);
  pin(config.col, col);
  const available = Object.keys(axes).filter(key =>
    key === 'year' ? !next.start || next.start !== next.end : !next[key]);
  const priority = [...new Set([config.row, config.col, ...available])].filter(k => available.includes(k));
  if (priority.length >= 2) [next.row, next.col] = priority;
  return next;
}

export function csvLine(values) {
  return values.map(input => {
    if (input === null || input === undefined || input === '') return '';
    if (typeof input === 'number') return String(input);
    let s = String(input);
    // Keep free-text fields from being evaluated as spreadsheet formulas.
    if (/^\s*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  }).join(',') + '\r\n';
}
