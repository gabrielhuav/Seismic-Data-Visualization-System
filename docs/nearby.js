// La distancia de cuerda en la esfera conserva el orden de la distancia geodésica.
const rad = Math.PI / 180;
function xyz(lat, lon) {
  const cos = Math.cos(lat * rad);
  return [cos * Math.cos(lon * rad), cos * Math.sin(lon * rad), Math.sin(lat * rad)];
}

function build(points) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let sum = 0;
  for (const p of points) {
    sum += p.population;
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j], p.coord[j]);
      hi[j] = Math.max(hi[j], p.coord[j]);
    }
  }
  const node = {lo, hi, sum, covered: false};
  if (points.length <= 12) {
    node.points = points;
  } else {
    const spans = hi.map((v, i) => v - lo[i]);
    const axis = spans.indexOf(Math.max(...spans));
    points.sort((a,b) => a.coord[axis] - b.coord[axis]);
    const mid = Math.floor(points.length / 2);
    node.left = build(points.slice(0, mid));
    node.right = build(points.slice(mid));
  }
  return node;
}

function query(node, target, max2, hits) {
  let nearest = 0;
  let farthest = 0;
  for (let i = 0; i < 3; i++) {
    const a = node.lo[i] - target[i];
    const b = node.hi[i] - target[i];
    nearest += a > 0 ? a*a : b < 0 ? b*b : 0;
    farthest += Math.max(a*a, b*b);
  }
  if (nearest > max2) return 0;
  if (farthest <= max2) {
    node.covered = true;
    return node.sum;
  }
  if (!node.points) return query(node.left, target, max2, hits) + query(node.right, target, max2, hits);
  let sum = 0;
  for (const p of node.points) {
    const d2 = (target[0]-p.coord[0])**2 + (target[1]-p.coord[1])**2 + (target[2]-p.coord[2])**2;
    if (d2 <= max2) {
      sum += p.population;
      hits[p.index] = 1;
    }
  }
  return sum;
}

function mark(node, hits, covered = false) {
  const all = covered || node.covered;
  if (node.points) {
    if (all) for (const p of node.points) hits[p.index] = 1;
  } else {
    mark(node.left, hits, all);
    mark(node.right, hits, all);
  }
}

self.onmessage = ({data: {cities, events, radius}}) => {
  const near = new Uint32Array(events.length / 2);
  const hits = new Uint8Array(cities.length / 3);
  if (hits.length && near.length) {
    const points = [];
    for (let i = 0; i < hits.length; i++) {
      points.push({coord:xyz(cities[3*i], cities[3*i+1]), population:cities[3*i+2], index:i});
    }
    const tree = build(points);
    const max2 = (2 * Math.sin(radius / (2 * 6371.0088))) ** 2;
    for (let i = 0; i < near.length; i++) {
      near[i] = query(tree, xyz(events[i*2], events[i*2+1]), max2, hits);
    }
    mark(tree, hits);
  }
  self.postMessage({near, hits}, [near.buffer, hits.buffer]);
};
