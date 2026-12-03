import type { ReactNode } from 'react';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

export function Panel({
  titleKey,
  area,
  meta,
  children,
}: {
  titleKey: MessageKey;
  area: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <section className="panel" data-area={area}>
      <div className="panel-head">
        <h2 id={`panel-${area}`}>{t(titleKey)}</h2>
        {meta ? <span className="panel-meta">{meta}</span> : null}
      </div>
      <div className="panel-body" role="region" aria-labelledby={`panel-${area}`} tabIndex={0}>
        {children}
      </div>
    </section>
  );
}
