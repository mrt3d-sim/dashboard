import { CircleCheck, Info, OctagonAlert, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useAppContext } from '../AppContext';
import { Show3D } from '../components/Show3D';
import { StatusBadge } from '../components/StatusBadge';
import { Tabs } from '../components/Tabs';
import type { Alert, Severity } from '../contracts/types';
import { ControlResult } from '../controls/ControlResult';
import { useControl } from '../controls/useControl';
import { say } from '../header/a11y.js';
import { useHeightVar } from '../header/heightVar';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { rowHash, type ViewId } from '../nav/views';
import { alertKey, type LoggedAlert } from '../state/reducer';
import { useStation } from '../state/StoreProvider';
import { alertText } from './alertText';
import { formatHm } from './format';

const SEVERITY_ICON: Record<Severity, LucideIcon> = { info: Info, warning: TriangleAlert, critical: OctagonAlert };
const NONE: readonly LoggedAlert[] = [];

const TOAST_MS = 6000;

type Tab = 'active' | 'all';

function AlertRow({ entry: { alert, cleared, past }, list, onNavigate }: {
  entry: LoggedAlert;
  list: RefObject<HTMLDivElement | null>;
  onNavigate?: (() => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const { client } = useAppContext();
  const off = useControlsOff();
  const incident = off === 'denied' ? undefined : alert.incident_id;
  const { run, pending } = useControl('clear');
  const Icon = SEVERITY_ICON[alert.severity];
  const text = alertText(t, alert);
  const from = formatHm(alert.raised_at, lang, true);
  const time = alert.cleared_at ? `${from}–${formatHm(alert.cleared_at, lang, true)}` : from;
  const { kind, id } = alert.subject;
  /** The viewer can focus a facility, or a train that is there; a platform has no focus id. */
  const in3D = useStation((s) => kind === 'facility' || (kind === 'train' && (s.station?.snapshot.trains.some((x) => x.id === id) ?? false)));
  /** The row goes with the incident: the keyboard then stays in the list. */
  const keepFocus = useCallback(
    (el: HTMLElement | null) => () => {
      if (el?.contains(document.activeElement)) list.current?.focus();
    },
    [list],
  );
  return (
    <li className={cleared ? 'alert-row is-cleared' : 'alert-row'} data-severity={alert.severity}>
      <Icon size={16} aria-hidden="true" />
      <div className="alert-main">
        <p className="alert-text">
          {past ? (
            text
          ) : (
            <a href={rowHash(alert.subject)} title={t('alert.open_row')} onClick={onNavigate}>
              {text}
            </a>
          )}
        </p>
        <p className="alert-meta">{t('alert.meta', { severity: t(`severity.${alert.severity}`), t: time })}</p>
        {cleared || !(in3D || incident) ? null : (
          <div className="alert-actions">
            {in3D && kind !== 'platform' ? <Show3D kind={kind} id={id} /> : null}
            {incident ? (
              <button
                ref={keepFocus}
                type="button"
                className="btn"
                aria-label={`${t('control.clear')}: ${text}`}
                disabled={off !== null}
                aria-disabled={pending || undefined}
                onClick={() => run((tr) => `${tr('control.clear')}, ${alertText(tr, alert)}`, () => client.clearIncident(incident))}
              >
                {t('control.clear')}
              </button>
            ) : null}
          </div>
        )}
      </div>
      {cleared ? <StatusBadge tone="muted" icon={CircleCheck} label={t('alert.cleared')} /> : null}
    </li>
  );
}

/**
 * Alerts center (DESIGN), in the panel and behind the bell: Aktif / Semua, newest first. An alert links to the row of
 * what caused it; alerts from before the clock was rebuilt close the Semua list as history.
 */
export function AlertCenter({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const log = useStation((s) => s.station?.alertLog) ?? NONE;
  const [tab, setTab] = useState<Tab>('active');
  const list = useRef<HTMLDivElement>(null);
  const active = log.filter((l) => !l.cleared);
  const current = tab === 'active' ? active : log.filter((l) => !l.past);
  const past = tab === 'active' ? [] : log.filter((l) => l.past);
  const rows = (entries: readonly LoggedAlert[]) => (
    <ul className="alert-list">
      {entries.map((l) => (
        <AlertRow key={alertKey(l.alert)} entry={l} list={list} onNavigate={onNavigate} />
      ))}
    </ul>
  );
  return (
    <div className="alert-center">
      <Tabs<Tab>
        label={t('panel.alerts')}
        tabs={[
          { id: 'active', label: t('alerts.tab.active'), count: active.length },
          { id: 'all', label: t('alerts.tab.all'), count: log.length },
        ]}
        value={tab}
        onChange={setTab}
        panelClass="alert-feed"
        panelRef={list}
      >
        {current.length > 0 ? rows(current) : null}
        {current.length + past.length === 0 ? <p className="panel-waiting">{t(tab === 'active' ? 'alert.empty.active' : 'alert.empty')}</p> : null}
        {past.length > 0 ? (
          <>
            <h3 className="alert-past">{t('alerts.past')}</h3>
            {rows(past)}
          </>
        ) : null}
      </Tabs>
      <ControlResult group="clear" />
    </div>
  );
}

function Toast({ alert, onClose }: { alert: Alert; onClose: (key: string) => void }) {
  const { t, lang } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const key = alertKey(alert);
  const brief = alert.severity === 'info';
  useEffect(() => {
    if (!brief) return;
    const timer = setTimeout(() => {
      if (!box.current?.contains(document.activeElement)) onClose(key);
    }, TOAST_MS);
    return () => clearTimeout(timer);
  }, [brief, key, onClose]);
  /** The toast goes with its alert: the keyboard then goes on in the page. */
  useLayoutEffect(() => {
    const el = box.current;
    return () => {
      if (el?.contains(document.activeElement)) document.querySelector('main')?.focus({ preventScroll: true });
    };
  }, []);
  const Icon = SEVERITY_ICON[alert.severity];
  const text = alertText(t, alert);
  return (
    <div ref={box} className="toast" data-severity={alert.severity}>
      <Icon size={18} aria-hidden="true" />
      <div className="alert-main">
        <p className="alert-text">{text}</p>
        <p className="alert-meta">{t('alert.meta', { severity: t(`severity.${alert.severity}`), t: formatHm(alert.raised_at, lang, true) })}</p>
      </div>
      <a className="btn" href={rowHash(alert.subject)} aria-label={`${t('alert.see')}: ${text}`} onClick={() => onClose(key)}>
        {t('alert.see')}
      </a>
      <button type="button" className="icon-btn" aria-label={`${t('control.dismiss')}: ${text}`} title={t('control.dismiss')} onClick={() => onClose(key)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Its height is room the page keeps free at its end, so that nothing stays under the toasts. */
function ToastStack({ view, children }: { view: ViewId; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useHeightVar(ref, '--toast-h');
  return (
    <div ref={ref} className="toast-stack" data-view={view}>
      {children}
    </div>
  );
}

/**
 * A new alert on every view: said aloud, and shown with a link to its cause (DESIGN "Alerts center"): an info for a few
 * seconds, the others until the alert is cleared. What is already there on joining is not news. CSS limits how many show.
 */
export function AlertAnnouncer({ view }: { view: ViewId }) {
  const { t } = useI18n();
  const ready = useStation((s) => s.station !== null);
  const log = useStation((s) => s.station?.alertLog) ?? NONE;
  const active = log.filter((l) => !l.cleared).map((l) => l.alert);
  /** Active alerts without a toast: there on joining, closed, or an info that had its time. */
  const [quiet, setQuiet] = useState<readonly string[] | null>(null);
  if (ready) {
    const keys = active.map(alertKey);
    const still = quiet?.filter((k) => keys.includes(k)) ?? keys;
    if (still.length !== quiet?.length) setQuiet(still);
  }
  const close = useCallback((key: string) => setQuiet((q) => [...(q ?? []), key]), []);
  const news = quiet ? active.filter((a) => !quiet.includes(alertKey(a))) : [];
  const critical = news.filter((a) => a.severity === 'critical');
  const toasts = [...critical, ...news.filter((a) => a.severity !== 'critical')];
  const top = log[0];
  const said = top && !top.cleared ? `${t(`severity.${top.alert.severity}`)}: ${alertText(t, top.alert)}` : '';
  const urgent = top?.alert.severity === 'critical';
  // "Bacakan" made its list at the start: without this it would pass over what has happened since.
  useEffect(() => say(said), [said]);
  return (
    <>
      <p className="sr-only" role="status">
        {urgent ? '' : said}
      </p>
      <p className="sr-only" role="alert">
        {urgent ? said : ''}
      </p>
      {toasts.length > 0 ? (
        <ToastStack view={view}>
          {toasts.map((a) => (
            <Toast key={alertKey(a)} alert={a} onClose={close} />
          ))}
        </ToastStack>
      ) : null}
    </>
  );
}
