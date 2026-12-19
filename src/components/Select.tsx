import { useSelect } from 'downshift';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface SelectProps<T extends string> {
  id: string;
  label: string;
  groups: { label: string; options: SelectOption<T>[] }[];
  value: T;
  onChange(value: T): void;
  disabled?: boolean;
}

/**
 * The one select (DESIGN "Shared controls", decision 260): a combobox button that keeps the focus, and a listbox. Keys, type-ahead and
 * `aria-activedescendant` are downshift's; this adds the groups and the side on which the list opens.
 */
export function Select<T extends string>({ id, label, groups, value, onChange, disabled = false }: SelectProps<T>) {
  const items = groups.flatMap((g) => g.options);
  const selected = items.find((it) => it.value === value) ?? null;
  const root = useRef<HTMLDivElement>(null);
  const { isOpen, highlightedIndex, closeMenu, selectItem, getLabelProps, getToggleButtonProps, getMenuProps, getItemProps } = useSelect({
    id,
    toggleButtonId: id,
    items,
    selectedItem: selected,
    itemToString: (it) => it?.label ?? '',
    itemToKey: (it) => it?.value,
    isItemDisabled: (it) => it.disabled === true,
    // A press elsewhere or a lost focus keeps the old value; only Tab chooses on the way out (below).
    stateReducer: (state, { type, changes }) => (type === useSelect.stateChangeTypes.ToggleButtonBlur ? { ...changes, selectedItem: state.selectedItem } : changes),
    onSelectedItemChange: ({ selectedItem }) => {
      if (selectedItem) onChange(selectedItem.value);
    },
  });

  useEffect(() => {
    if (disabled) closeMenu();
  }, [disabled, closeMenu]);

  useLayoutEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('[role=listbox]');
    if (!isOpen || !root.current || !list) return;
    const { top, bottom } = root.current.getBoundingClientRect();
    // Clear of the sticky header, and of the toasts, the phone's bottom bar and the disclaimer.
    const bars = getComputedStyle(document.documentElement);
    const above = top - (parseFloat(bars.scrollPaddingTop) || 0);
    const below = innerHeight - bottom - (parseFloat(bars.scrollPaddingBottom) || 0);
    list.style.setProperty('--room', `${Math.max(above, below)}px`);
    list.dataset['up'] = String(list.offsetHeight > below && above > below);
  }, [isOpen]);

  const onKeyDown = (e: KeyboardEvent) => {
    const it = items[highlightedIndex];
    if (e.key === 'Tab' && isOpen && it) selectItem(it);
  };

  return (
    <>
      <label className="control-label" {...getLabelProps()}>
        {label}
      </label>
      <div className="select" ref={root}>
        <button type="button" className="field select-button" {...getToggleButtonProps({ disabled, onKeyDown })}>
          <span className="select-value">{selected?.label}</span>
          <ChevronDown className="menu-chevron" size={16} aria-hidden="true" />
        </button>
        <div className="select-list" hidden={!isOpen} {...getMenuProps()}>
          {isOpen
            ? groups.map((group, g) => (
                <div key={group.label} role="group" aria-labelledby={`${id}-group-${g}`}>
                  <div id={`${id}-group-${g}`} className="menu-group-label">
                    {group.label}
                  </div>
                  {group.options.map((it) => {
                    const index = items.indexOf(it);
                    return (
                      <div key={it.value} className="select-option" data-active={index === highlightedIndex || undefined} {...getItemProps({ item: it, index })}>
                        {it.label}
                        {it === selected ? <Check className="menu-check" size={16} aria-hidden="true" /> : null}
                      </div>
                    );
                  })}
                </div>
              ))
            : null}
        </div>
      </div>
    </>
  );
}
