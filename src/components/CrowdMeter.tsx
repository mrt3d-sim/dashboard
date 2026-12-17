import { User, Users, UsersRound, type LucideIcon } from 'lucide-react';
import type { CrowdLevel } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { formatPercent } from '../panels/format';
import type { Tone } from './StatusBadge';

export const CROWD_ICON: Record<CrowdLevel, LucideIcon> = {
  normal: User,
  busy: Users,
  crowded: UsersRound,
};

export const CROWD_TONE: Record<CrowdLevel, Tone> = { normal: 'plain', busy: 'warn', crowded: 'bad' };

export function CrowdMeter({ occupancy, level }: { occupancy: number; level: CrowdLevel }) {
  const { t, lang } = useI18n();
  const Icon = CROWD_ICON[level];
  const pct = Math.min(100, Math.max(0, Math.round(occupancy * 100)));
  return (
    <div className="crowd-meter" data-level={level}>
      <div
        className="crowd-meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t('platform.occupancy')}
      >
        <div className="crowd-meter-fill" style={{ width: `${pct}%` }} />
        <span className="crowd-meter-tick" style={{ left: '60%' }} aria-hidden="true" />
        <span className="crowd-meter-tick" style={{ left: '85%' }} aria-hidden="true" />
      </div>
      <span className="crowd-meter-read">
        <Icon size={16} aria-hidden="true" />
        <span className="num">{formatPercent(occupancy, lang)}</span>
        <span aria-hidden="true">·</span>
        <span>{t(`crowd.${level}`)}</span>
      </span>
    </div>
  );
}
