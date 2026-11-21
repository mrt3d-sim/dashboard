import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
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
}: {
  labelKey: MessageKey;
  options: PillOption<T>[];
  value: T | undefined;
  onChange: (v: T) => void;
  disabled?: boolean;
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
    const from = selectedIndex >= 0 ? selectedIndex : 0;
    const next = options[(from + dir + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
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
          onClick={() => onChange(o.value)}
          className="pill"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
