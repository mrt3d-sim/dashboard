import type { ReactNode } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

/** Columns out of 12 (DESIGN Layout, at 1200 px and up). */
export type Span = 4 | 6 | 8 | 12;

export function Panel({ titleKey, area, span, children }: { titleKey: MessageKey; area: string; span: Span; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <section className="panel" data-area={area} data-span={span} aria-labelledby={`panel-${area}`}>
      <h2 id={`panel-${area}`}>{t(titleKey)}</h2>
      <div className="panel-body">{children}</div>
    </section>
  );
}
