import { Bell, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { AlertRows } from '../panels/AlertFeed';
import type { LoggedAlert } from '../state/reducer';
import { useStation } from '../state/StoreProvider';
import { useDismiss } from './Menu';

const focusOnOpen = (el: HTMLElement | null) => el?.focus();
const NONE: readonly LoggedAlert[] = [];
type Tab = 'active' | 'all';
const TABS: Tab[] = ['active', 'all'];
const TAB_LABEL = { active: 'alerts.tab.active', all: 'alerts.tab.all' } as const;

/**
 * Alerts center (DESIGN "Alerts center"): the bell with the active count opens Aktif / Semua, newest first; resolved
 * alerts stay in Semua, muted, with "Selesai".
 */
export function AlertsBell() {
  const { t } = useI18n();
  const log = useStation((s) => s.station?.alertLog) ?? NONE;
  const active = log.filter((l) => !l.cleared);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('active');
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const close = () => setOpen(false);
  useDismiss(open, close, root, button);
  const rows = tab === 'active' ? active : log;
  const counts: Record<Tab, number> = { active: active.length, all: log.length };

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
    setTab(TABS[to]!);
    tabRefs.current[to]?.focus();
  };

  return (
    <div className="menu-root" ref={root}>
      <button
        ref={button}
        type="button"
        className="header-control bell"
        aria-label={t('alerts.bell', { n: active.length })}
        title={t('panel.alerts')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={18} aria-hidden="true" />
        <span className="tool-label" aria-hidden="true">
          {t('panel.alerts')}
        </span>
        {active.length > 0 ? (
          <span className="bell-count" aria-hidden="true">
            {active.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div ref={focusOnOpen} tabIndex={-1} className="menu alerts-center" role="dialog" id={id} aria-labelledby={`${id}-title`}>
          <div className="alerts-head">
            <h2 id={`${id}-title`} className="popover-title">
              {t('panel.alerts')}
            </h2>
            <button type="button" className="icon-btn" aria-label={t('alerts.close')} onClick={() => {
              setOpen(false);
              button.current?.focus();
            }}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="alerts-tabs" role="tablist" aria-label={t('panel.alerts')} onKeyDown={onTabKey}>
            {TABS.map((k, i) => (
              <button
                key={k}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${k}`}
                aria-selected={tab === k}
                aria-controls={`${id}-list`}
                tabIndex={tab === k ? 0 : -1}
                onClick={() => setTab(k)}
              >
                {t(TAB_LABEL[k])}
                <span className="panel-count">
                  <span className="sr-only">, </span>
                  {counts[k]}
                </span>
              </button>
            ))}
          </div>
          <div className="alerts-scroll" role="tabpanel" id={`${id}-list`} aria-labelledby={`${id}-tab-${tab}`}>
            {rows.length === 0 ? (
              <p className="menu-hint">{t(tab === 'active' ? 'alert.empty.active' : 'alert.empty')}</p>
            ) : (
              <AlertRows rows={rows} />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
