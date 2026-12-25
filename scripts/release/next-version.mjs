#!/usr/bin/env node
// Prints the next version from the highest existing vX.Y.Z git tag.
// Usage: node scripts/release/next-version.mjs [patch|minor|major]
import { execFileSync } from 'node:child_process';

const bump = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major'].includes(bump)) {
  console.error(`Invalid bump "${bump}" (patch|minor|major)`);
  process.exit(1);
}
let tags = [];
try {
  tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split(/\r?\n/);
} catch {}
let best = [0, 0, 0];
let found = false;
for (const tag of tags) {
  const m = tag.trim().match(/^v(\d+)\.(\d+)\.(\d+)$/);
  if (!m) continue;
  const v = m.slice(1).map(Number);
  if (!found || v[0] - best[0] || v[1] - best[1] || v[2] - best[2]) {
    const greater = !found || v[0] > best[0] || (v[0] === best[0] && (v[1] > best[1] || (v[1] === best[1] && v[2] > best[2])));
    if (greater) best = v;
  }
  found = true;
}
let [major, minor, patch] = best;
if (!found) {
  console.log('1.0.0');
} else {
  if (bump === 'major') { major++; minor = 0; patch = 0; }
  else if (bump === 'minor') { minor++; patch = 0; }
  else patch++;
  console.log(`${major}.${minor}.${patch}`);
}
