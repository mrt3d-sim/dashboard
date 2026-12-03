import data from './splash-markers.json';

type Range = readonly [start: number, end: number];

function range(name: string): Range {
  const m = data.markers.find((x) => x.name === name);
  if (!m) throw new Error(`splash marker missing: ${name}`);
  return [m.start, m.end];
}

export const INTRO: Range = range('intro');
export const OUTRO: Range = range('outro');
export const REDUCED_MOTION_FRAME: number = data.reducedMotionFrame;
export const SPLASH_HARD_CAP_MS = 2700;
export const SPLASH_REDUCED_MS = 1500;
