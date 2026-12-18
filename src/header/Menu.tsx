import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

/** Open layers, the innermost last. */
const layers: object[] = [];

/**
 * Closes on Escape (focus back to the trigger), on a pointer press outside `root` and `trigger`, when focus leaves them and when another view opens. Escape is
 * consumed, so only the innermost open layer closes.
 */
export function useDismiss(open: boolean, close: () => void, root: RefObject<HTMLElement | null>, trigger: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return;
    const layer = {};
    layers.push(layer);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || layers.at(-1) !== layer) return;
      e.preventDefault();
      close();
      trigger.current?.focus();
    };
    const outside = (e: Event) => {
      if (![root, trigger].some((r) => r.current?.contains(e.target as Node))) close();
    };
    const onNavigate = () => {
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      close();
    };
    window.addEventListener('hashchange', onNavigate);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      window.removeEventListener('hashchange', onNavigate);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open, close, root, trigger]);
}

export interface MenuItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  lang?: string;
  /** Shown, reachable with the arrows, but not selectable; the menu's `disabledLabel` says why. */
  disabled?: boolean;
}

interface MenuProps<T extends string> {
  /** Accessible name of the trigger, e.g. "Bahasa: Bahasa Indonesia". */
  label: string;
  /** Shows `label` as a tooltip on hover and keyboard focus, in place of the browser's `title` (which never shows on focus). */
  tip?: boolean;
  /** Visible trigger content. */
  trigger: ReactNode;
  triggerClass: string;
  items: MenuItem<T>[];
  value: T;
  onSelect(id: T): void;
  /** Rendered under the items, inside the menu (hints, disabled options). */
  footer?: ReactNode;
  /** Extra class on the root, e.g. to open the menu from the left edge. */
  className?: string;
  /** Says once, over the disabled items, why they cannot be chosen; each of them is described by it. */
  disabledLabel?: string;
}

/** Menu button with `menuitemradio` items (WAI-ARIA menu button): Enter/Space/↓ open, arrows move, Enter selects, Esc closes. */
export function Menu<T extends string>({ label, tip = false, trigger, triggerClass, items, value, onSelect, footer, className, disabledLabel }: MenuProps<T>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);

  const checked = Math.max(0, items.findIndex((it) => it.id === value));
  const checkedRef = useRef(checked);
  useEffect(() => {
    checkedRef.current = checked;
  });
  // Only on opening: a re-render while open (OS theme flip under "system") must not pull focus back.
  useEffect(() => {
    if (open) refs.current[checkedRef.current]?.focus();
  }, [open]);

  const choose = (next: T) => {
    if (items.find((it) => it.id === next)?.disabled) return;
    onSelect(next);
    setOpen(false);
    button.current?.focus();
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = refs.current.indexOf(document.activeElement as HTMLElement);
    const n = items.length;
    const to =
      e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to >= 0) {
      e.preventDefault();
      refs.current[to]?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  };

  const row = (it: MenuItem<T>, i: number) => (
    <div
      key={it.id}
      ref={(el) => {
        refs.current[i] = el;
      }}
      role="menuitemradio"
      aria-checked={it.id === value}
      aria-disabled={it.disabled || undefined}
      aria-describedby={it.disabled && disabledLabel ? `${id}-off` : undefined}
      tabIndex={-1}
      lang={it.lang}
      className="menu-item"
      onClick={() => choose(it.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose(it.id);
        }
      }}
    >
      {it.icon}
      <span>{it.label}</span>
      {it.id === value ? <Check className="menu-check" size={16} aria-hidden="true" /> : null}
    </div>
  );
  // shortcut: one group from the first to the last disabled item, right while they are contiguous (the station menu); split into runs if not.
  const first = disabledLabel ? items.findIndex((it) => it.disabled) : -1;
  const last = items.findLastIndex((it) => it.disabled);

  return (
    <div className={className ? `menu-root ${className}` : 'menu-root'} ref={root}>
      <button
        ref={button}
        type="button"
        className={triggerClass}
        aria-label={label}
        title={tip ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {trigger}
        <ChevronDown className="menu-chevron" size={16} aria-hidden="true" />
        {tip ? (
          <span className="tip" aria-hidden="true">
            {label}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="menu" role="menu" id={id} aria-label={label} onKeyDown={onMenuKey}>
          {first < 0 ? (
            items.map(row)
          ) : (
            <>
              {items.slice(0, first).map(row)}
              <div role="group" aria-labelledby={`${id}-off`}>
                <div id={`${id}-off`} className="menu-group-label">
                  {disabledLabel}
                </div>
                {items.slice(first, last + 1).map((it, i) => row(it, first + i))}
              </div>
              {items.slice(last + 1).map((it, i) => row(it, last + 1 + i))}
            </>
          )}
          {footer}
        </div>
      ) : null}
    </div>
  );
}
