import { Check, OctagonX, TriangleAlert } from 'lucide-react';
import type { ControlOutcome } from '../api/client';
import { useI18n } from '../i18n/I18nProvider';

export function ControlResult({ outcome, pending }: { outcome: ControlOutcome | null; pending: boolean }) {
  const { t } = useI18n();
  let tone: 'ok' | 'warn' | 'bad' | 'muted' = 'muted';
  let Icon: typeof Check | null = null;
  let text = '';
  if (pending) {
    text = t('control.pending');
  } else if (outcome) {
    switch (outcome.kind) {
      case 'ack':
        tone = 'ok';
        Icon = Check;
        text = t('control.ack');
        break;
      case 'reject':
        tone = 'bad';
        Icon = OctagonX;
        text = t(`reason.${outcome.reason}`);
        break;
      case 'timeout':
        tone = 'warn';
        Icon = TriangleAlert;
        text = t('control.timeout');
        break;
      case 'unreachable':
        tone = 'bad';
        Icon = OctagonX;
        text = t('control.unreachable');
        break;
    }
  }
  return (
    <p role="status" className="control-result" data-tone={tone}>
      {text ? (
        <>
          {Icon ? <Icon size={14} aria-hidden="true" /> : null}
          <span>{text}</span>
        </>
      ) : null}
    </p>
  );
}
