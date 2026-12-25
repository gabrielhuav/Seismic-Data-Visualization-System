// Run with Node.js 22.12 or later, from any working directory.
import assert from 'node:assert/strict';
import {withEconomy} from '../docs/economy.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {axes, defaults, makeDimensions, compute, auditCatalog} from '../docs/laboratorio/olap.js';

const read = path => readFileSync(new URL('../docs/data/' + path, import.meta.url));
const records = gunzipSync(read('events.bin')).toString('utf8').trimEnd().split('\n').map(line => {
  const [id,date,utc,time,mag,lat,lon,depth,ref,state] = JSON.parse(line);
  return {id,date,utc,time,mag,lat,lon,depth,ref,state};
});
const states = JSON.parse(read('states.json'));
const locations = JSON.parse(read('localities.json'));
const places = JSON.parse(gunzipSync(read('localities.json.gz')));
const folds = JSON.parse(read('utc-folds.json'));
assert.equal(records.length,319592);
assert.equal(states.length,32);
assert.equal(places.length,189432);
assert.equal(locations.length,4189);
assert.equal(locations.filter(c => c.pop >= 50000).length,232);
assert.equal(Object.keys(folds).length,81);
assert.equal(records.filter(e => folds[e.id] && folds[e.id] !== e.utc).length,39);
assert.equal(folds[100689], '2017-10-30');
assert.equal(folds[100578], '2017-10-29');
assert.equal(records[91665].utc, '2017-09-08');

// Figure 3: test the full selection, before the historical PHP display limit.
const map2024 = records.filter(e => e.date.startsWith('2024-') && e.mag >= 2);
assert.equal(map2024.length,28320);
const ranked = map2024.map(e => e.mag).sort((a,b) => b-a);
assert.equal(ranked[0],6.3);
assert.equal(ranked[499],4.2);

// Figure 4: an absent impact row is null, not a zero-valued indicator.
const impacts = JSON.parse(gunzipSync(read('impact.bin')));
assert.equal(impacts.length,records.length);
assert.ok(records.every((e,i) => e.id === i));
assert.ok(impacts.every(v => v === null || Number.isFinite(v)));
assert.equal(impacts.filter(Number.isFinite).length,196576);
const all2017 = records.filter(e => e.date.startsWith('2017-') && e.mag >= 5);
assert.equal(all2017.length,83);
const report = all2017.filter(e => Number.isFinite(impacts[e.id]));
assert.equal(report.length,47);
const distribution = {};
for (const e of report) distribution[e.state] = (distribution[e.state] || 0) + 1;
assert.deepEqual(distribution,{'03':1,'06':2,'12':7,'14':1,'20':34,'21':1,'25':1});
assert.equal(report.filter(e => e.date.startsWith('2017-09-')).length,28);
const peak = report.reduce((a,b) => impacts[a.id] > impacts[b.id] ? a : b);
assert.deepEqual([peak.id,peak.date,peak.mag,impacts[peak.id]],[101260,'2017-11-03',5.6,10854723.374]);
const strongest = report.reduce((a,b) => a.mag > b.mag ? a : b);
assert.deepEqual([strongest.id,strongest.mag],[94787,7.1]);

// Compare with the independently exported, ID-sorted SQL report. The first
// eight columns are numeric or ISO dates. The final text can contain commas.
const csv = readFileSync(new URL('../docs/figuras/figura-4.csv',import.meta.url),'utf8');
const [header,...lines] = csv.trimEnd().split(/\r?\n/);
assert.equal(header,'id_sismo,fecha_local,magnitud,latitud,longitud,profundidad_km,poblacion_archivada,impacto_economico,referencia');
const exported = lines.map(line => line.split(',',8));
assert.deepEqual(exported.map(r => Number(r[0])),report.map(e => e.id));
assert.deepEqual(exported.map(r => [r[1],+r[2],+r[3],+r[4],+r[5],+r[7]]),
  report.map(e => [e.date,e.mag,e.lat,e.lon,e.depth,impacts[e.id]]));
assert.equal(exported.reduce((sum,r) => sum + Number(r[6]),0),185497428);

const {complete,subset,subsetUtc} = auditCatalog(records);
assert.deepEqual([complete.count,complete.days,complete.months,complete.years],[315497,74927,2423,205]);
assert.deepEqual([subset.count,subset.days,subsetUtc.count],[5836,1209,5819]);
const dims = makeDimensions(records, states);
for (const row of Object.keys(axes)) {
  for (const col of Object.keys(axes)) {
    if (row === col) continue;
    const cube = compute(records,{...defaults, row, col},dims);
    let count = 0;
    for (const line of cube.cells.values()) {
      for (const cell of line.values()) count += cell.count;
    }
    assert.equal(count,315497);
    assert.equal(cube.total.strong,6369);
  }
}
const jal = compute(records,{...defaults,scope:'all',start:'2017',end:'2017',state:'14'},dims);
assert.equal(jal.total.count,670);
assert.deepEqual(Array.from(jal.cells.get('2017').values(),c=>c.count),[40,45,57,33,62,63,58,89,56,47,58,62]);

// Exercise the worker with a direct Haversine reference for each town and event.
let output;
globalThis.self = {postMessage(data) {output = data;}};
await import('../docs/nearby.js');
const toRad = n => n*Math.PI/180;
function distance(a,b) {
  const h = Math.sin(toRad(b.lat-a.lat)/2)**2 +
    Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(toRad(b.lon-a.lon)/2)**2;
  return 2*6371.0088*Math.asin(Math.sqrt(h));
}
function test(events, towns, radius) {
  const coords = Float64Array.from(events.flatMap(e => [e.lat,e.lon]));
  const cities = Float64Array.from(towns.flatMap(c => [c.lat,c.lon,c.pop]));
  self.onmessage({data:{events:coords,cities,radius}});
  const union = new Set();
  const totals = events.map(e => towns.reduce((sum,town,i) => {
    if (distance(e,town)>radius) return sum;
    union.add(i);
    return sum+town.pop;
  },0));
  assert.deepEqual(Array.from(output.near),totals);
  assert.deepEqual(Array.from(output.hits),towns.map((_,i)=>Number(union.has(i))));
  return Array.from(union).reduce((sum,i)=>sum+towns[i].pop,0);
}
assert.equal(test(jal.selected,locations.filter(c=>c.state==='14'&&c.pop>=50000),50),4778510);
// Proximity counts each nearby town once, even across earthquakes.
const towns = locations.filter(c => c.pop >= 50000);
assert.equal(test(report,towns,50),894309);
assert.equal(output.hits.reduce((a,b) => a+b,0),4);
assert.equal(output.near.reduce((a,b) => a+b,0),1947838);
assert.equal(test(all2017,towns,50),1213195);
assert.equal(output.hits.reduce((a,b)=>a+b,0),6);
assert.equal(Math.max(...all2017.map(e=>e.mag)),8.2);
assert.equal(test([strongest],towns,75),246650);
assert.deepEqual(towns.filter((t,i)=>output.hits[i]).map(t=>t.name).sort(),['Atlixco','Cuautla']);
assert.equal(test([strongest],places,50),423617);
assert.equal(output.hits.reduce((a,b)=>a+b,0),799);

// Keep the archived indicator separate from the CE 2019 data used by both maps.
const historical = new Map(states.map(s=>[s.id,s.production]));
assert.ok(records.every(e=>impacts[e.id]===null || impacts[e.id]===historical.get(e.state)));
const economic = withEconomy(states);
const totals = [0,0,0];
const csvRows=read('economia_ce2019.csv').toString('utf8').trim().split(/\r?\n/).slice(1);
assert.equal(csvRows.length,32);
assert.equal(new Set(csvRows.map(row=>row.split(',')[0])).size,32);
for(const line of csvRows) {
  const [id,name,census,year,sector,unit,pbt,ci,vacb,,source]=line.split(',');
  const s=economic.find(t=>t.id===id);
  assert.deepEqual([s.name,s.production,s.intermediate,s.added,s.source],[name,+pbt,+ci,+vacb,source]);
  assert.deepEqual([census,year,sector,unit],['CE 2019','2018','Sector privado y paraestatal','Miles de pesos']);
  assert.ok(Math.abs(+pbt-ci-vacb)<=1);
  [+pbt,+ci,+vacb].forEach((v,i)=>{totals[i]+=v;});
}
assert.deepEqual(totals,[22212249973,12228449718,9983800256]);
const sample = records.filter((_,i) => i%5101===0);
for (const radius of [1,50,500]) test(sample, locations, radius);
test([],locations,50);
test(sample,[],50);
console.log('OK: catalog, figures 3 and 4, impact indicators, UTC audit, 20 OLAP axis combinations, Jalisco, proximity and CE 2019.');
