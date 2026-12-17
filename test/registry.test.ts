import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FacilityId, Snapshot } from '../src/contracts/types';
import en from '../src/i18n/en.json';
import id from '../src/i18n/id.json';
import type { Translate } from '../src/i18n/I18nProvider';
import { FACILITY_IDS, facilityMeta } from '../src/reference/facilities';
import { facilityName } from '../src/reference/facilityName';

const SEED = '../simulator/internal/seed/facilities.json';

const translate = (catalog: Record<string, string>): Translate => (key, params = {}) =>
  catalog[key]!.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
const ours = FACILITY_IDS.map((f) => {
  const { type, level } = facilityMeta(f);
  return { id: f, type, level, label: { id: facilityName(translate(id), f), en: facilityName(translate(en), f) } };
});

/** Contract 0.2.0, platform/contracts/README.md "Facility registry". */
describe('facility registry', () => {
  it('has its ids, types and levels', () => {
    const idsOf = (type: string, level: string) => ours.filter((f) => f.type === type && f.level === level).map((f) => f.id);
    expect(idsOf('escalator', 'concourse')).toEqual(['ESC-C1', 'ESC-C2', 'ESC-C3', 'ESC-C4']);
    expect(idsOf('escalator', 'platform')).toEqual(['ESC-P1', 'ESC-P2']);
    expect(idsOf('stair', 'concourse')).toEqual(['STR-C1', 'STR-C2', 'STR-C3', 'STR-C4']);
    expect(idsOf('stair', 'platform')).toEqual(['STR-P1', 'STR-P2', 'STR-P3']);
    expect(idsOf('lift', 'concourse')).toEqual(['LFT-2', 'LFT-3']);
    expect(idsOf('lift', 'platform')).toEqual(['LFT-1']);
    expect(idsOf('gate_array', 'concourse')).toEqual(['GATE-1', 'GATE-2']);
    expect(idsOf('platform_screen_doors', 'platform')).toEqual(['PSD-1', 'PSD-2']);
    expect(ours).toHaveLength(20);
  });

  it('is in the order of the recorded stream', () => {
    const first = JSON.parse(readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n')[0]!) as Snapshot;
    expect(first.facilities.map((f) => f.id)).toEqual(FACILITY_IDS);
  });

  it.skipIf(!existsSync(SEED))('equals the simulator seed, labels included', () => {
    const seed = JSON.parse(readFileSync(SEED, 'utf8')) as { id: FacilityId; type: string; level: string; label: { id: string; en: string } }[];
    expect(ours).toEqual(seed.map(({ id: f, type, level, label }) => ({ id: f, type, level, label })));
  });
});
