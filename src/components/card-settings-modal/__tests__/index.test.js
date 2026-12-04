import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

import CardSettingsModal from '../index';

const kpi = (id) => ({ id, label: id, accountId: 1, query: `q_${id}` });
const KPIS = ['a', 'b', 'c', 'd'].map(kpi);

const renderModal = (props = {}) =>
  render(
    <CardSettingsModal
      isOpen
      setIsOpen={jest.fn()}
      workloadName="API"
      savedKpis={KPIS}
      {...props}
    />
  );

const heroToggle = (id) =>
  screen.getByRole('button', { name: new RegExp(`set ${id} as hero`, 'i') });

describe('CardSettingsModal heroes', () => {
  it('allows up to three heroes and disables the rest with a tooltip', () => {
    renderModal({ savedHeroIds: ['a', 'b', 'c'] });
    expect(heroToggle('d')).toBeDisabled();
    // Native title (not nr1 Tooltip, which renders beneath the modal dialog),
    // and the reason is in the accessible name too.
    expect(heroToggle('d').closest('.hero-toggle-wrap')).toHaveAttribute(
      'title',
      expect.stringMatching(/up to 3 hero kpis/i)
    );
    expect(heroToggle('d')).toHaveAccessibleName(/up to 3 hero kpis/i);
    // Unsetting one frees a slot.
    fireEvent.click(heroToggle('a'));
    expect(heroToggle('d')).not.toBeDisabled();
  });

  it('saves the selected hero ids', async () => {
    const onSave = jest.fn(async () => ({}));
    renderModal({ savedHeroIds: ['a'], onSave });
    fireEvent.click(heroToggle('c'));
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ heroIds: ['a', 'c'] })
    );
  });
});

describe('CardSettingsModal description', () => {
  const descriptionInput = () =>
    screen.getByRole('textbox', { name: /description/i });

  it('shows the saved description with a length counter', () => {
    renderModal({ savedDescription: 'Checkout' });
    expect(descriptionInput()).toHaveValue('Checkout');
    expect(descriptionInput()).toHaveAttribute('maxLength', '140');
    expect(screen.getByText('8/140')).toBeInTheDocument();
  });

  it('marks the modal dirty and saves the trimmed description', async () => {
    const onSave = jest.fn(async () => ({}));
    renderModal({ onSave });
    fireEvent.change(descriptionInput(), {
      target: { value: '  Payments API  ' },
    });
    expect(screen.getByText(/unsaved changes/i)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Payments API' })
    );
  });
});
