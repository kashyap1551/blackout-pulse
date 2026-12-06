// Draws the world once into assets/world.svg (run with `npm run build:map`). The result is committed.
// Dev dependencies only: world-atlas (Natural Earth 1:50m, ISC), topojson-client, topojson-simplify and d3-geo (all ISC).
// Nothing here runs in the visitor's browser.

import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoEqualEarth, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { ISO_NUMERIC_TO_ALPHA2 } from '../src/lib/iso.js';
import { countryName } from '../src/lib/names.js';

// Shapes with no ISO number that IODA still names: Kosovo is "XK" in IODA's answers.
const NO_NUMBER_CODES = { Kosovo: 'XK' };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const WIDTH = 1000;
const HEIGHT = 440;
const ANTARCTICA = '010';
const KEEP = 0.15; // keep the most important 15% of points: about 190 KB instead of 1 MB, and every country keeps a shape

const raw = JSON.parse(await readFile(require.resolve('world-atlas/countries-50m.json'), 'utf8'));
const pre = presimplify(raw);
const topo = simplify(pre, quantile(pre, KEEP));
const countries = feature(topo, topo.objects.countries).features.filter((f) => f.id !== ANTARCTICA);

const projection = geoEqualEarth().fitExtent([[4, 4], [WIDTH - 4, HEIGHT - 4]], { type: 'FeatureCollection', features: countries });
const draw = geoPath(projection).digits(1);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const noCode = [];
const paths = [];
for (const f of countries) {
  const d = draw(f);
  if (!d) continue;
  const mapName = f.properties && f.properties.name ? f.properties.name : 'Unknown';
  const iso2 = f.id ? ISO_NUMERIC_TO_ALPHA2[f.id] : NO_NUMBER_CODES[mapName];
  const name = iso2 ? countryName(iso2, mapName) : mapName;
  if (!iso2) {
    noCode.push(`${name} (${f.id ?? 'no id'})`);
    paths.push(`<path class="country no-code" data-name="${esc(name)}" d="${d}"><title>${esc(name)}</title></path>`);
  } else {
    paths.push(`<path class="country" data-iso2="${iso2}" data-name="${esc(name)}" d="${d}"><title>${esc(name)}</title></path>`);
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" class="world" role="img" aria-labelledby="map-title">
<title id="map-title">World map of IODA's outage detections. The list beside it has the same information.</title>
${paths.join('\n')}
</svg>
`;

await mkdir(path.join(ROOT, 'assets', 'licences'), { recursive: true });
await writeFile(path.join(ROOT, 'assets', 'world.svg'), svg);

// Keep the licences of the map data and of the libraries used to draw it.
for (const pkg of ['world-atlas', 'topojson-client', 'topojson-simplify', 'd3-geo']) {
  await copyFile(path.join(ROOT, 'node_modules', pkg, 'LICENSE'), path.join(ROOT, 'assets', 'licences', `${pkg}-LICENSE.txt`));
}

console.log(`assets/world.svg: ${paths.length} shapes, ${(Buffer.byteLength(svg) / 1024).toFixed(0)} KB`);
console.log(`Shapes with no clear code (not coloured): ${noCode.join(', ') || 'none'}`);
