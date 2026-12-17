import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { ConfirmLabel } from '../controls/Confirm';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';

export interface PillOption<T extends string | number> {
  value: T;
  label: string;
}

export function PillRadioGroup<T extends string | number>({
  labelKey,
  options,
  value,
  onChange,
  disabled = false,
  confirm,
}: {
  labelKey: MessageKey;
  options: PillOption<T>[];
  value: T | undefined;
  onChange: (v: T, pressed: HTMLElement) => void;
  disabled?: boolean;
  /** For a choice that can take a second press: the option waiting for it, or null. */
  confirm?: T | null;
}) {
  const { t } = useI18n();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabbable = selectedIndex >= 0 ? selectedIndex : 0;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (dir === 0 || disabled) return;
    e.preventDefault();
    // Focus only: a choice can be a command to the simulator, so Enter or Space sends it, not every step on the way.
    const from = Math.max(0, refs.current.indexOf(document.activeElement as HTMLButtonElement));
    refs.current[(from + dir + options.length) % options.length]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={t(labelKey)} onKeyDown={onKeyDown} className="pill-group">
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={i === selectedIndex}
          tabIndex={i === tabbable ? 0 : -1}
          disabled={disabled}
          onClick={(e) => onChange(o.value, e.currentTarget)}
          className="pill"
          data-armed={o.value === confirm || undefined}
          aria-label={o.value === confirm ? `${t('control.confirm')}: ${o.label}` : undefined}
        >
          {confirm === undefined ? o.label : <ConfirmLabel armed={o.value === confirm}>{o.label}</ConfirmLabel>}
        </button>
      ))}
    </div>
  );
}
