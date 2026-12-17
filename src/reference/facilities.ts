import type { FacilityId, FacilityType } from '../contracts/types';

export const LEVELS = ['concourse', 'platform'] as const;

export interface FacilityMeta {
  id: FacilityId;
  type: FacilityType;
  level: (typeof LEVELS)[number];
  number: number;
}

/** Contract 0.2.0 (platform/contracts/README.md, "Facility registry"), in registry order. */
export const FACILITY_IDS: FacilityId[] = [
  'ESC-C1', 'ESC-C2', 'ESC-C3', 'ESC-C4',
  'ESC-P1', 'ESC-P2',
  'STR-C1', 'STR-C2', 'STR-C3', 'STR-C4',
  'STR-P1', 'STR-P2', 'STR-P3',
  'LFT-1', 'LFT-2', 'LFT-3',
  'GATE-1', 'GATE-2',
  'PSD-1', 'PSD-2',
];

const TYPES: Record<string, FacilityType> = {
  ESC: 'escalator',
  STR: 'stair',
  LFT: 'lift',
  GATE: 'gate_array',
  PSD: 'platform_screen_doors',
};

export function facilityMeta(id: FacilityId): FacilityMeta {
  const [prefix = '', rest = ''] = id.split('-');
  const type = TYPES[prefix];
  if (!type) throw new Error(`unknown facility id: ${id}`);
  // The ids of lifts and doors do not carry their level: LFT-1 goes down to the platform, the other lifts up to the street.
  const level = rest.startsWith('P') || prefix === 'PSD' || id === 'LFT-1' ? 'platform' : 'concourse';
  return { id, type, level, number: Number(rest.replace(/\D/g, '')) };
}
