// Run with Node.js 22.12 or later, from any working directory.
import assert from 'node:assert/strict';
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
const sample = records.filter((_,i) => i%5101===0);
for (const radius of [1,50,500]) test(sample, locations, radius);
test([],locations,50);
test(sample,[],50);
console.log('OK: catalog, UTC audit, 20 OLAP axis combinations, Jalisco and proximity.');
