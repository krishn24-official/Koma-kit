// Builds src/data/world.json: country outlines drawn ready for the map chart.
// Outlines: Natural Earth (public domain), via the world-atlas package, 1:110m.
// Projection: Equal Earth, so countries keep their true size relative to each other.
// Run with: node scripts/make-world.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const world = JSON.parse(
  readFileSync(new URL('../node_modules/world-atlas/countries-110m.json', import.meta.url)),
);
const DROP = new Set(['Antarctica', 'Fr. S. Antarctic Lands']);

const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
function project([lon, lat]) {
  const l = (lon * Math.PI) / 180, p = (lat * Math.PI) / 180;
  const t = Math.asin(M * Math.sin(p)), t2 = t * t, t6 = t2 * t2 * t2;
  return [
    (l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))),
    -t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)),
  ];
}

// A ring that jumps across the 180° line (Russia, Fiji, Alaska) is cut into an east and a
// west piece; points past the line are pulled back onto it.
function splitAtDateLine(poly) {
  const crosses = poly[0].some((p, i) => i && Math.abs(p[0] - poly[0][i - 1][0]) > 180);
  if (!crosses) return [poly];
  const east = poly.map((ring) => ring.map(([x, y]) => [Math.min(x < 0 ? x + 360 : x, 180), y]));
  const west = poly.map((ring) => ring.map(([x, y]) => [Math.max(x > 0 ? x - 360 : x, -180), y]));
  return [east, west];
}

const countries = feature(world, world.objects.countries).features.filter(
  (f) => !DROP.has(f.properties.name),
);
const rings = countries.map((f) => {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.flatMap(splitAtDateLine).map((poly) => poly.map((ring) => ring.map(project)));
});

let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
for (const c of rings)
  for (const poly of c)
    for (const ring of poly)
      for (const [x, y] of ring) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
const WIDTH = 1000;
const k = WIDTH / (x1 - x0);
const height = Math.round((y1 - y0) * k);
const at = ([x, y]) => [(x - x0) * k, (y - y0) * k];
const r1 = (n) => Math.round(n * 10) / 10;

const out = countries.map((f, i) => {
  let path = '';
  let best = { area: 0, cx: 0, cy: 0 };
  for (const poly of rings[i]) {
    poly.forEach((ring, j) => {
      const pts = ring.map(at);
      path += pts.map(([x, y], n) => (n ? 'L' : 'M') + r1(x) + ' ' + r1(y)).join('') + 'Z';
      if (j) return;
      // The label sits at the middle of the biggest piece (mainland, not islands).
      let a = 0, cx = 0, cy = 0;
      for (let n = 0; n < pts.length - 1; n++) {
        const [xa, ya] = pts[n], [xb, yb] = pts[n + 1];
        const c = xa * yb - xb * ya;
        a += c; cx += (xa + xb) * c; cy += (ya + yb) * c;
      }
      if (Math.abs(a) > best.area) best = { area: Math.abs(a), cx: cx / (3 * a), cy: cy / (3 * a) };
    });
  }
  return { name: f.properties.name, path: path.replace(/\.0(?=[ LMZ])/g, ''), x: r1(best.cx), y: r1(best.cy) };
});

// Places too small for these outlines, drawn as dots: [name, longitude, latitude].
const SMALL = [
  ['Singapore', 103.82, 1.35],
  ['Hong Kong', 114.17, 22.32],
  ['Macau', 113.55, 22.2],
  ['Bahrain', 50.56, 26.07],
  ['Malta', 14.4, 35.9],
  ['Mauritius', 57.55, -20.3],
  ['Maldives', 73.5, 3.2],
  ['Seychelles', 55.45, -4.65],
  ['Barbados', -59.55, 13.15],
  ['Andorra', 1.55, 42.5],
  ['Monaco', 7.42, 43.74],
];
const points = SMALL.map(([name, lon, lat]) => {
  const [x, y] = at(project([lon, lat]));
  return { name, x: r1(x), y: r1(y) };
});

writeFileSync(
  new URL('../src/data/world.json', import.meta.url),
  JSON.stringify({ width: WIDTH, height, countries: out, points }),
);
console.log(out.length, 'countries,', WIDTH, 'x', height);
