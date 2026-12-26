import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = [
  ...['ndjson', 'history.json'].map((ending) => ({
    from: resolve(root, `../platform/contracts/fixtures/bhi-weekday-am-peak.${ending}`),
    to: resolve(root, `public/mock/bhi-weekday-am-peak.${ending}`),
  })),
  { from: resolve(root, '../platform/design/tokens.css'), to: resolve(root, 'src/styles/tokens.css') },
  { from: resolve(root, '../platform/design/a11y.css'), to: resolve(root, 'src/styles/a11y.css') },
  { from: resolve(root, '../platform/design/a11y.js'), to: resolve(root, 'src/header/a11y.js') },
  { from: resolve(root, '../platform/reference/stations.json'), to: resolve(root, 'src/data/stations.json') },
  { from: resolve(root, '../platform/reference/timetable-bhi.json'), to: resolve(root, 'src/data/timetable-bhi.json') },
  ...(['light', 'dark'] as const).map((theme) => ({
    from: resolve(root, `../assets/dist/brand/logo-${theme}.png`),
    to: resolve(root, `src/assets/brand/logo-${theme}.png`),
  })),
];
const check = process.argv.includes('--check');

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

let failed = false;
for (const { from, to } of FILES) {
  if (!existsSync(from)) {
    console.log(`sync-upstream: sibling file absent, skipping: ${from}`);
    continue;
  }
  if (check) {
    if (!existsSync(to)) {
      console.error(`sync-upstream: missing local copy: ${to}`);
      failed = true;
    } else if (sha256(from) !== sha256(to)) {
      console.error(`sync-upstream: drift (sha256 mismatch): ${to}; run pnpm sync:upstream`);
      failed = true;
    }
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`sync-upstream: copied ${from} -> ${to}`);
}
process.exit(failed ? 1 : 0);
