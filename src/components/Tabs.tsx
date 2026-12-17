import { useId, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: string | number;
}

/** WAI-ARIA tabs: one Tab stop, arrows select, the panel belongs to the selected tab. */
export function Tabs<T extends string>({ label, tabs, value, onChange, panelClass, panelRef, children }: {
  label: string;
  tabs: TabItem<T>[];
  value: T;
  onChange(id: T): void;
  panelClass?: string;
  panelRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = tabs.length;
    const at = tabs.findIndex((x) => x.id === value);
    const to = { ArrowRight: (at + 1) % n, ArrowLeft: (at - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(tabs[to]!.id);
    refs.current[to]?.focus();
  };
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-${tab.id}`}
            aria-selected={tab.id === value}
            aria-controls={`${id}-panel`}
            tabIndex={tab.id === value ? 0 : -1}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.count === undefined ? null : (
              <span className="tab-count">
                <span className="sr-only">, </span>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
      <div ref={panelRef} className={panelClass} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`} tabIndex={0}>
        {children}
      </div>
    </>
  );
}
