#!/usr/bin/env node
// Stamps every version file of the project. Usage: node scripts/release/set-version.mjs X.Y.Z
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('Usage: set-version.mjs X.Y.Z');
  process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const file = (p) => path.join(root, p);

function editJson(p, fn) {
  const raw = readFileSync(file(p), 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const data = JSON.parse(raw);
  fn(data);
  writeFileSync(file(p), JSON.stringify(data, null, 2).replace(/\n/g, eol) + eol);
  console.log(`stamped ${p}`);
}

editJson('extension/package.json', (d) => { d.version = version; });
editJson('extension/package-lock.json', (d) => {
  d.version = version;
  if (d.packages?.['']) d.packages[''].version = version;
});

function editText(p, re, repl) {
  const raw = readFileSync(file(p), 'utf8');
  if (!re.test(raw)) throw new Error(`version pattern not found in ${p}`);
  writeFileSync(file(p), raw.replace(re, repl));
  console.log(`stamped ${p}`);
}
editText('extension/core/Cargo.toml', /^version\s*=\s*"[^"]*"/m, `version = "${version}"`);
editText('extension/core/Cargo.lock', /(name = "scrobble-core"\r?\nversion = )"[^"]*"/, `$1"${version}"`);
editText('extension/manifest.json', /("version"\s*:\s*)"[^"]*"/, `$1"${version}"`);


