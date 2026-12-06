import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ISO_NUMERIC_TO_ALPHA2 } from '../src/lib/iso.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

function filesUnder(dir) {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    return statSync(path.join(ROOT, rel)).isDirectory() ? filesUnder(rel) : [rel];
  });
}

describe('the map and the page files', () => {
  // Test 14
  it("every data-iso2 in assets/world.svg is a two-letter code from src/lib/iso.js (or XK, IODA's code for Kosovo)", () => {
    const svg = read('assets/world.svg');
    const codes = [...svg.matchAll(/data-iso2="([^"]*)"/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(150);
    const known = new Set([...Object.values(ISO_NUMERIC_TO_ALPHA2), 'XK']);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(known.has(code), `${code} is not in iso.js`).toBe(true);
    }
  });

  // Test 15
  // The live address appears only in the link-preview tags and the canonical link (read by other sites, never loaded).
  it('the page loads nothing from other sites except IODA', () => {
    const allowed = new Set(['api.ioda.inetintel.cc.gatech.edu', 'ioda.inetintel.cc.gatech.edu', 'kashyap1551.github.io']);
    const files = ['index.html', 'styles.css', ...filesUnder('src')];
    const outside = [];
    for (const file of files) {
      const text = read(file);
      for (const m of text.matchAll(/(?:https?:)?\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) {
        if (!allowed.has(m[1].toLowerCase())) outside.push(`${file}: ${m[0]}`);
      }
    }
    expect(outside).toEqual([]);
  });
});
