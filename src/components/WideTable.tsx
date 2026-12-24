import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider';

/** Around a table: where it is wider than its panel (a narrow screen, larger text) it scrolls there, by keyboard too. */
export function WideTable({ name, children }: { name: string; children: ReactNode }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = box.current;
    const table = el?.querySelector('table');
    if (!el || !table || typeof ResizeObserver !== 'function') return;
    // The panel's width: the box has a padding of its own once it scrolls.
    const ro = new ResizeObserver(() => setWide(table.offsetWidth > el.parentElement!.clientWidth));
    ro.observe(el);
    ro.observe(table);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="wide-table" {...(wide ? { tabIndex: 0, role: 'group', 'aria-label': t('table.scroll', { name }) } : {})}>
      {children}
    </div>
  );
}
