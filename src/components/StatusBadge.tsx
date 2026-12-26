import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Only faults get a tinted chip: `plain` (normal) and `notice` (worth a look, no fault) are icon and word without one. */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted' | 'plain' | 'notice';

export function StatusBadge({ tone, icon: Icon, label }: { tone: Tone; icon: LucideIcon; label: ReactNode }) {
  return (
    <span className="status-badge" data-tone={tone}>
      <Icon size={14} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
