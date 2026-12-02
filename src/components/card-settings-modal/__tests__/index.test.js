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
    expect(screen.getByTestId('nr1-Tooltip')).toHaveAttribute(
      'data-tooltip-text',
      expect.stringMatching(/up to 3 hero kpis/i)
    );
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
