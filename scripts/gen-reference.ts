import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const csv = resolve(root, '../platform/docs/research/data/bundaran-hi-timetable.csv');
const out = resolve(root, 'src/reference/timetable.json');

if (!existsSync(csv)) {
  console.error(`gen-reference: CSV missing: ${csv}`);
  process.exit(1);
}

const rows = readFileSync(csv, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '').slice(1);
const sources = new Set<string>();
const byDay: Record<string, string[]> = { weekday: [], weekend_holiday: [] };
for (const line of rows) {
  const [day, , time, source] = line.split(',');
  if (!day || !time || !source) {
    console.error(`gen-reference: malformed row: ${line}`);
    process.exit(1);
  }
  sources.add(source);
  const list = byDay[day];
  if (!list) {
    console.error(`gen-reference: unknown day_type: ${day}`);
    process.exit(1);
  }
  list.push(time);
}
if (sources.size !== 1) {
  console.error(`gen-reference: expected exactly one source_url, found ${sources.size}`);
  process.exit(1);
}

const data = {
  source: [...sources][0],
  weekday: byDay['weekday']?.sort(),
  weekend_holiday: byDay['weekend_holiday']?.sort(),
};
writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
console.log(`gen-reference: wrote ${out}`);
