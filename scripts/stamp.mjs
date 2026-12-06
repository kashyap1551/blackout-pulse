// Writes the release version into every address of a page file: `npm run stamp`, before committing page changes.
// The version is the first 10 characters of a SHA-256 over index.html, styles.css, src/**/*.js,
// assets/world.svg and favicon.svg, each read with its version tags blanked out first, so stamping never
// changes the version it stamps. A changed file gives new addresses, so a returning visitor's browser
// fetches every file of a new release fresh instead of mixing it with old files from its cache.
// Node only, no dependencies. tests/stamp.test.js fails when the stamp is out of date.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TAG = /\?v=[0-9a-f]{10}/g;

// The page files, as paths from the repository root with forward slashes, in a fixed order.
export function pageFiles(root) {
  const scripts = readdirSync(path.join(root, 'src'), { recursive: true })
    .map((f) => `src/${String(f).split(path.sep).join('/')}`)
    .filter((f) => f.endsWith('.js'));
  return ['index.html', 'styles.css', ...scripts.sort(), 'assets/world.svg', 'favicon.svg'];
}

export const blankTags = (text) => text.replace(TAG, '');

export function computeVersion(root) {
  const hash = createHash('sha256');
  for (const file of pageFiles(root)) {
    hash.update(`${file}\0`);
    hash.update(blankTags(readFileSync(path.join(root, file), 'utf8')));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 10);
}

// Adds ?v=<version> to each address of a page file: in index.html the href and src of this site's files,
// in scripts the relative imports and the map's address.
export function stampText(file, text, version) {
  const clean = blankTags(text);
  const tag = `?v=${version}`;
  if (file === 'index.html') {
    return clean.replace(/(\s(?:href|src)=")((?:src\/|assets\/)?[\w.-]+\.(?:css|js|svg))"/g, `$1$2${tag}"`);
  }
  if (file.endsWith('.js')) {
    return clean
      .replace(/(\bfrom\s+'|\bimport\s*\(\s*'|\bimport\s+')(\.{1,2}\/[\w./-]+\.js)'/g, `$1$2${tag}'`)
      .replace(/'(assets\/[\w./-]+\.svg)'/g, `'$1${tag}'`);
  }
  return clean;
}

export function stamp(root) {
  const version = computeVersion(root);
  const changed = [];
  for (const file of pageFiles(root).filter((f) => f === 'index.html' || f.startsWith('src/'))) {
    const full = path.join(root, file);
    const before = readFileSync(full, 'utf8');
    const after = stampText(file, before, version);
    if (after !== before) {
      writeFileSync(full, after);
      changed.push(file);
    }
  }
  return { version, changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { version, changed } = stamp(root);
  console.log(`Version ${version}. ${changed.length ? `Stamped: ${changed.join(', ')}` : 'Every address already carries it.'}`);
}
