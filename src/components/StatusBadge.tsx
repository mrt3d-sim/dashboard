import type { LucideIcon } from 'lucide-react';

/** `plain` is the quiet normal state: icon and word without a chip, so only exceptions stand out. */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted' | 'plain';

export function StatusBadge({ tone, icon: Icon, label }: { tone: Tone; icon: LucideIcon; label: string }) {
  return (
    <span className="status-badge" data-tone={tone}>
      <Icon size={14} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
