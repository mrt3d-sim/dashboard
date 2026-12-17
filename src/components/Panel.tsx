import type { ReactNode } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

/** Columns out of 12 (DESIGN Layout, at 1200 px and up). */
export type Span = 4 | 6 | 8 | 12;

/** `quiet` keeps the title for assistive tech only: the panel's tabs already name what it shows. */
export function Panel({ titleKey, area, span, quiet = false, children }: { titleKey: MessageKey; area: string; span: Span; quiet?: boolean; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <section className="panel" data-area={area} data-span={span} aria-labelledby={`panel-${area}`}>
      <h2 id={`panel-${area}`} className={quiet ? 'sr-only' : undefined}>{t(titleKey)}</h2>
      <div className="panel-body">{children}</div>
    </section>
  );
}
