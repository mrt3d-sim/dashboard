import type { FacilityId, FacilityType } from '../contracts/types';

export const LEVELS = ['concourse', 'platform'] as const;

export interface FacilityMeta {
  id: FacilityId;
  type: FacilityType;
  level: (typeof LEVELS)[number];
  number: number;
}

export const FACILITY_IDS: FacilityId[] = [
  'ESC-C1', 'ESC-C2', 'ESC-C3', 'ESC-C4',
  'ESC-P1', 'ESC-P2', 'ESC-P3', 'ESC-P4',
  'STR-C1', 'STR-C2',
  'STR-P1', 'STR-P2', 'STR-P3', 'STR-P4', 'STR-P5',
  'LFT-1',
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
  const level = rest.startsWith('P') || prefix === 'PSD' ? 'platform' : 'concourse';
  return { id, type, level, number: Number(rest.replace(/\D/g, '')) };
}
