/**
 * TC-UFB-046 — a field with a value list that also takes a typed value.
 * [Corpus: tests TC-UFB-046] [Corpus: fr FR-109]
 */
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ChoiceField } from './ChoiceField';

const CHOICES = [
  { code: 'BECMG', words: 'Lasting change' },
  { code: 'TEMPO', words: 'Comes and goes' },
  { code: 'FM', words: 'New conditions from' },
];

/** The field with its own state. */
function setup(value = 'TEMPO') {
  const onCommit = vi.fn();
  function Host() {
    const [now, setNow] = useState(value);
    return (
      <ChoiceField
        id="kind"
        label="Change"
        value={now}
        choices={CHOICES}
        onCommit={(next) => {
          onCommit(next);
          setNow(next);
        }}
      />
    );
  }
  render(
    <>
      <label htmlFor="kind">Change</label>
      <Host />
      <button type="button">After</button>
    </>,
  );
  const input = screen.getByRole('combobox', { name: 'Change' });
  return { user: userEvent.setup(), input, onCommit };
}
const rows = () => screen.queryAllByRole('option').map((row) => row.textContent);

describe('AC42 field with a value list', () => {
  it('shows every value with its words on a click', async () => {
    const { user, input } = setup();
    expect(rows()).toEqual([]);
    await user.click(input);
    expect(rows()).toEqual([
      'BECMGLasting change',
      'TEMPOComes and goes',
      'FMNew conditions from',
    ]);
  });

  it('picks a value with the mouse and keeps the focus', async () => {
    const { user, input, onCommit } = setup();
    await user.click(input);
    await user.click(screen.getByRole('option', { name: /BECMG/ }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('BECMG');
    expect(input).toHaveValue('BECMG');
    expect(input).toHaveFocus();
    expect(rows()).toEqual([]);
  });

  it('picks with the arrow keys and Enter', async () => {
    const { user, input, onCommit } = setup();
    await user.tab();
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
    const first = screen.getByRole('option', { name: /BECMG/ });
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', first.id);
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('FM');
    expect(input).toHaveFocus();
  });

  it('keeps the value on Enter when nothing was chosen', async () => {
    const { user, input, onCommit } = setup();
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(rows()).toEqual([]);
    expect(input).toHaveValue('TEMPO');
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('closes on Escape without a change', async () => {
    const { user, input, onCommit } = setup();
    await user.click(input);
    await user.keyboard('XX{Escape}');
    expect(input).toHaveValue('TEMPO');
    expect(rows()).toEqual([]);
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}{Enter}');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('finds values by code and by words', async () => {
    const { user, input } = setup('');
    await user.type(input, 'last');
    expect(rows()[0]).toBe('BECMGLasting change');
    await user.clear(input);
    await user.type(input, 'fm');
    expect(rows()).toEqual(['FMNew conditions from']);
  });

  it('offers a value that is not listed as the last row, with a warning', async () => {
    const { user, input, onCommit } = setup();
    await user.clear(input);
    await user.type(input, 'xxxx');
    expect(rows()).toEqual(['XXXXUse as typed. Not in the official list.']);
    expect(screen.getByRole('option')).toHaveClass('wp-choice__row--typed');
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('XXXX');
  });

  it('keeps what was typed when the operator leaves the field', async () => {
    const { user, input, onCommit } = setup();
    await user.clear(input);
    await user.type(input, 'prob30  tempo ');
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('PROB30 TEMPO');
  });
});
