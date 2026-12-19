import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

type Fruit = 'apple' | 'banana' | 'blueberry' | 'cherry' | 'date';
const GROUPS = [
  { label: 'First', options: [{ value: 'apple', label: 'Apple' }, { value: 'banana', label: 'Banana', disabled: true }, { value: 'blueberry', label: 'Blueberry' }] },
  { label: 'Second', options: [{ value: 'cherry', label: 'Cherry' }, { value: 'date', label: 'Date' }] },
] satisfies { label: string; options: { value: Fruit; label: string; disabled?: boolean }[] }[];

function setup() {
  const onChange = vi.fn();
  function Field({ disabled = false }: { disabled?: boolean }) {
    const [value, setValue] = useState<Fruit>('blueberry');
    return (
      <>
        <Select id="fruit" label="Fruit" groups={GROUPS} value={value} disabled={disabled} onChange={(v) => { onChange(v); setValue(v); }} />
        <button type="button">After</button>
      </>
    );
  }
  const { rerender } = render(<Field />);
  const box = screen.getByRole('combobox', { name: 'Fruit' });
  box.focus();
  return { onChange, box, user: userEvent.setup(), disable: () => rerender(<Field disabled />), enable: () => rerender(<Field />) };
}
const active = () => document.getElementById(screen.getByRole('combobox').getAttribute('aria-activedescendant') ?? '')?.textContent;

describe('Select (DESIGN "Shared controls", decision 260)', () => {
  it('names its parts and marks the chosen option', async () => {
    const { box, user } = setup();
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.keyboard('{Enter}');
    expect(box).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox', { name: 'Fruit' })).toHaveAttribute('id', box.getAttribute('aria-controls'));
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Blueberry');
    expect(screen.getByRole('group', { name: 'Second' })).toContainElement(screen.getByRole('option', { name: 'Date' }));
    expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute('aria-disabled', 'true');
    expect(box).toHaveFocus();
  });

  it.each(['{Enter}', ' ', '{ArrowDown}', '{ArrowUp}'])('"%s" opens on the chosen option', async (key) => {
    const { user } = setup();
    await user.keyboard(key);
    expect(active()).toBe('Blueberry');
  });

  it('arrows skip what is switched off, Home and End go to the ends, letters jump to the next match', async () => {
    const { box, user, onChange } = setup();
    await user.keyboard('{Enter}{ArrowUp}');
    expect(active()).toBe('Apple');
    await user.keyboard('{End}');
    expect(active()).toBe('Date');
    await user.keyboard('{Home}');
    expect(active()).toBe('Apple');
    await user.keyboard('c');
    expect(active()).toBe('Cherry');
    expect(box).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['{Enter}', ' '])('"%s" chooses', async (key) => {
    const { box, user, onChange } = setup();
    await user.keyboard(`{Enter}{End}${key}`);
    expect(onChange.mock.calls).toEqual([['date']]);
    expect(box).toHaveTextContent('Date');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('Tab chooses and goes on; Esc and a press elsewhere keep the old value', async () => {
    const { box, user, onChange } = setup();
    await user.keyboard('{Enter}{End}{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.keyboard('{Enter}{End}');
    await user.click(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(box).toHaveTextContent('Blueberry');
    box.focus();
    await user.keyboard('{Enter}{End}');
    await user.tab();
    expect(onChange.mock.calls).toEqual([['date']]);
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });

  it('closes when it is switched off, and stays closed', async () => {
    const { box, user, disable, enable } = setup();
    await user.keyboard('{Enter}');
    disable();
    expect(box).toBeDisabled();
    expect(screen.queryByRole('listbox')).toBeNull();
    enable();
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
