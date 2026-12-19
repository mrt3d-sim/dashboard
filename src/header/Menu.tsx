import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

/** What the arrows reach; the theme menu's switched-off checkbox is not among them. */
const ITEM = '[role=menuitem], [role=menuitemradio]';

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

/** The keys and focus of a menu button (WAI-ARIA menu button): Enter/Space/↓ open on item `start`, ↑ ↓ Home End move, Esc and Tab close. */
export function useMenuButton(start = 0) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>(ITEM) ?? []);
  const focusStart = useEffectEvent(() => items()[start]?.focus());
  // Only on opening: a re-render while open (OS theme flip under "system") must not pull focus back.
  useEffect(() => {
    if (open) focusStart();
  }, [open]);

  return {
    open,
    root,
    closeToButton: () => {
      setOpen(false);
      button.current?.focus();
    },
    buttonProps: {
      ref: button,
      type: 'button',
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      'aria-controls': open ? id : undefined,
      onClick: () => setOpen((o) => !o),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' && !open) {
          e.preventDefault();
          setOpen(true);
        }
      },
    },
    menuProps: {
      ref: menu,
      role: 'menu',
      id,
      onKeyDown: (e: KeyboardEvent) => {
        const all = items();
        const i = all.indexOf(document.activeElement as HTMLElement);
        const n = all.length;
        const to =
          e.key === 'ArrowDown' ? (i + 1) % n : e.key === 'ArrowUp' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
        if (to >= 0) {
          e.preventDefault();
          all[to]?.focus();
        } else if (e.key === 'Tab') setOpen(false);
      },
    },
  } as const;
}

/** Menu button with `menuitemradio` items; Enter selects. */
export function Menu<T extends string>({ label, tip = false, trigger, triggerClass, items, value, onSelect, footer, className, disabledLabel }: MenuProps<T>) {
  const { open, root, closeToButton, buttonProps, menuProps } = useMenuButton(Math.max(0, items.findIndex((it) => it.id === value)));
  const { id } = menuProps;

  const choose = (next: T) => {
    if (items.find((it) => it.id === next)?.disabled) return;
    onSelect(next);
    closeToButton();
  };

  const row = (it: MenuItem<T>) => (
    <div
      key={it.id}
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
        {...buttonProps}
        className={triggerClass}
        aria-label={label}
        title={tip ? undefined : label}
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
        <div {...menuProps} className="menu" aria-label={label}>
          {first < 0 ? (
            items.map(row)
          ) : (
            <>
              {items.slice(0, first).map(row)}
              <div role="group" aria-labelledby={`${id}-off`}>
                <div id={`${id}-off`} className="menu-group-label">
                  {disabledLabel}
                </div>
                {items.slice(first, last + 1).map(row)}
              </div>
              {items.slice(last + 1).map(row)}
            </>
          )}
          {footer}
        </div>
      ) : null}
    </div>
  );
}
