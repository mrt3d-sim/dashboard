import type { ReactNode } from 'react';
import { HOUR_S, ON_TIME_S, type Kpis } from './kpis';

const W = 240;
const H = 32;
/** A deviation this long fills the height; longer ones are cut there. */
const DEVIATION_MAX_S = 180;

type Series = Kpis['series'];

/** Cumulative steps: one up per departure, flat until now. */
function steps(times: number[], top: number, x: (t: number) => number): string {
  const y = (n: number) => H - 2 - (n / Math.max(1, top)) * (H - 4);
  return times.reduce((d, t, i) => `${d}H${x(t).toFixed(1)}V${y(i + 1).toFixed(1)}`, `M0 ${y(0)}`) + `H${W}`;
}

/** The last hour of one KPI, decorative: the card's text carries the figures. Incident onsets are dashed red lines. */
export function Sparkline({ kind, series, now }: { kind: 'waiting' | 'departures' | 'on_time'; series: Series; now: number }) {
  const x = (t: number) => ((t - now + HOUR_S) / HOUR_S) * W;
  let marks: ReactNode;
  if (kind === 'waiting') {
    // A floor, so one or two people do not draw a full-height peak.
    const top = Math.max(20, ...series.waiting.map((w) => w.n));
    const points = series.waiting.map((w) => `${x(w.t).toFixed(1)},${(H - 2 - (w.n / top) * (H - 4)).toFixed(1)}`);
    marks = <polyline className="spark-line" points={points.join(' ')} />;
  } else if (kind === 'departures') {
    const top = Math.max(series.departed.length, series.scheduled.length);
    marks = (
      <>
        <path className="spark-sched" d={steps(series.scheduled, top, x)} />
        <path className="spark-line" d={steps(series.departed, top, x)} />
      </>
    );
  } else {
    const h = (s: number) => Math.max(2, (Math.min(s, DEVIATION_MAX_S) / DEVIATION_MAX_S) * H);
    marks = (
      <>
        <line className="spark-sched" x1={0} x2={W} y1={H - h(ON_TIME_S)} y2={H - h(ON_TIME_S)} />
        {series.deviation.map((d) => (
          <rect key={d.t} className="spark-bar" data-late={d.s > ON_TIME_S} x={Math.min(x(d.t), W - 5)} y={H - h(d.s)} width={5} height={h(d.s)} />
        ))}
      </>
    );
  }
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <line className="spark-base" x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} />
      {marks}
      {series.incidents.map((t) => (
        <line key={t} className="spark-inc" x1={x(t)} x2={x(t)} y1={0} y2={H} />
      ))}
    </svg>
  );
}
