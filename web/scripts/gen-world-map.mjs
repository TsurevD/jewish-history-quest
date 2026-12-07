// Generates web/public/world-land.svg (equirectangular 1000x500) from Natural Earth 110m via world-atlas.
// Run: node scripts/gen-world-map.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { geoEquirectangular, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const land = require("world-atlas/land-110m.json");

const projection = geoEquirectangular()
  .scale(1000 / (2 * Math.PI))
  .translate([500, 250])
  .precision(0.1);

const pathGen = geoPath(projection);
const geo = feature(land, land.objects.land);
const d = pathGen(geo)
  .replace(/(\d+\.\d{1})\d+/g, "$1"); // trim precision to keep file small

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500"><path d="${d}" fill="#F4EEE1" stroke="#CDBF9F" stroke-width="0.6" stroke-linejoin="round"/></svg>`;

const out = path.join(process.cwd(), "public", "world-land.svg");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, svg);
console.log(`Wrote ${out} (${(svg.length / 1024).toFixed(1)} KB)`);
