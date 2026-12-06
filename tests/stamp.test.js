import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeVersion, pageFiles } from '../scripts/stamp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const isLocal = (ref) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(ref);

// Every address of a file on this site that the page loads, found without the stamp script's help.
function references() {
  const refs = [];
  const html = read('index.html');
  for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) if (isLocal(m[1])) refs.push({ file: 'index.html', ref: m[1] });
  for (const m of read('styles.css').matchAll(/url\(\s*['"]?([^'")]+)/g)) if (isLocal(m[1])) refs.push({ file: 'styles.css', ref: m[1] });
  for (const file of pageFiles(ROOT).filter((f) => f.startsWith('src/'))) {
    // Any quoted text that names a page file: imports, and fetches such as the map.
    for (const m of read(file).matchAll(/(['"`])([^'"`\s]*\.(?:js|css|svg)(?:\?[^'"`\s]*)?)\1/g)) {
      if (isLocal(m[2])) refs.push({ file, ref: m[2] });
    }
  }
  return refs;
}

describe('release version tags', () => {
  const version = computeVersion(ROOT);

  it('the version is the first 10 characters of a SHA-256', () => {
    expect(version).toMatch(/^[0-9a-f]{10}$/);
  });

  it('covers index.html, styles.css, every script, the map and the favicon', () => {
    const files = pageFiles(ROOT);
    for (const f of ['index.html', 'styles.css', 'src/app.js', 'src/lib/answer.js', 'src/lib/events.js', 'src/lib/ioda.js', 'src/lib/names.js', 'src/lib/render.js', 'src/lib/time.js', 'assets/world.svg', 'favicon.svg']) {
      expect(files).toContain(f);
    }
  });

  it('every page-file address in index.html, styles.css and src/ carries exactly the current version (run `npm run stamp` if not)', () => {
    const refs = references();
    const wanted = ['styles.css', 'favicon.svg', 'src/app.js', 'assets/world.svg', './lib/answer.js', './events.js'];
    for (const w of wanted) expect(refs.some((r) => r.ref.split('?')[0] === w), `no address for ${w}`).toBe(true);
    const wrong = refs.filter((r) => !r.ref.endsWith(`?v=${version}`)).map((r) => `${r.file}: ${r.ref}`);
    expect(wrong).toEqual([]);
  });

  it('every file a tagged address names exists', () => {
    for (const { file, ref } of references()) {
      const base = file === 'index.html' || ref.startsWith('assets/') ? ROOT : path.join(ROOT, path.dirname(file));
      expect(() => readFileSync(path.join(base, ref.split('?')[0])), `${file}: ${ref}`).not.toThrow();
    }
  });
});
