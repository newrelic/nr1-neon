import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';

import SettingsModal from '../index';

const baseProps = {
  isSettingsModalOpen: true,
  savedTitle: 'Payments',
  savedDescription: 'Payment platform',
  savedHideUnacknowledged: false,
};

const renderModal = (props = {}) =>
  render(<SettingsModal {...baseProps} {...props} />);

// Both panels are always in the DOM (they sit in the horizontal slider track),
// so "Delete board" appears twice — scope queries to the relevant panel.
const settingsPanel = () => document.querySelector('.settings-panel');
const confirmPanel = () => document.querySelector('.confirm-panel');
const clickDeleteTrigger = () =>
  fireEvent.click(within(settingsPanel()).getByText('Delete board'));
const clickDeleteConfirm = () =>
  fireEvent.click(within(confirmPanel()).getByText('Delete board'));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SettingsModal', () => {
  it('is hidden when isSettingsModalOpen is false', () => {
    renderModal({ isSettingsModalOpen: false });
    const frame = document.querySelector('.modal-frame');
    expect(frame.className).not.toMatch(/slide-in/);
  });

  it('shows the title, description and action buttons when open', () => {
    renderModal();
    const panel = within(settingsPanel());
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(panel.getByText('Payments')).toBeInTheDocument();
    expect(panel.getByText('Payment platform')).toBeInTheDocument();
    expect(panel.getByText('Save')).toBeInTheDocument();
    expect(panel.getByText('Delete board')).toBeInTheDocument();
  });

  it('reveals a text field when the title edit icon is clicked', () => {
    renderModal();
    expect(screen.queryByLabelText('Title')).toBeNull();
    fireEvent.click(screen.getByLabelText('Edit title'));
    expect(screen.getByLabelText('Title')).toHaveValue('Payments');
  });

  it('returns to the read-only view when the edit close icon is clicked', () => {
    renderModal();
    fireEvent.click(screen.getByLabelText('Edit title'));
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Done editing title'));
    expect(screen.queryByLabelText('Title')).toBeNull();
    // Back to the display row with the edit pencil available again.
    expect(screen.getByLabelText('Edit title')).toBeInTheDocument();
  });

  it('saves edited title/description and the toggle via onSave', async () => {
    const onSave = jest.fn(async () => ({}));
    const setIsSettingsModalOpen = jest.fn();
    renderModal({ onSave, setIsSettingsModalOpen });

    fireEvent.click(screen.getByLabelText('Edit title'));
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Payments v2' },
    });
    fireEvent.click(screen.getByLabelText('Hide unacknowledged count'));

    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });

    expect(onSave).toHaveBeenCalledWith({
      title: 'Payments v2',
      description: 'Payment platform',
      hideUnacknowledged: true,
      showStatusHistory: false,
      statusHistoryHours: 6,
      autoRefreshMinutes: 5,
    });
    expect(setIsSettingsModalOpen).toHaveBeenCalledWith(false);
  });

  it('leaves status history off by default and saves turning it on', async () => {
    const onSave = jest.fn(async () => ({}));
    renderModal({ onSave });
    const toggle = screen.getByLabelText('Show status history');
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ showStatusHistory: true })
    );
  });

  it('offers the time period only while status history is on', () => {
    renderModal();
    expect(screen.queryByText('Time period')).toBeNull();
    fireEvent.click(screen.getByLabelText('Show status history'));
    expect(screen.getByText('Time period')).toBeInTheDocument();
    const period = within(
      screen.getByRole('radiogroup', { name: /time period/i })
    );
    expect(period.getByRole('radio', { name: '6 hours' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(period.getByRole('radio', { name: '24 hours' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
  });

  it('saves a changed time period', async () => {
    const onSave = jest.fn(async () => ({}));
    renderModal({ onSave, savedShowStatusHistory: true });
    fireEvent.click(screen.getByRole('radio', { name: '24 hours' }));
    expect(screen.getByTestId('nr1-InlineMessage').textContent).toMatch(
      /unsaved changes/i
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        showStatusHistory: true,
        statusHistoryHours: 24,
      })
    );
  });

  it('offers Off, 5, 10 and 15 minute auto-refresh, defaulting to 5', () => {
    renderModal();
    const interval = within(
      screen.getByRole('radiogroup', { name: /auto-refresh interval/i })
    );
    expect(interval.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Off',
      '5 min',
      '10 min',
      '15 min',
    ]);
    expect(interval.getByRole('radio', { name: '5 min' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('saves a changed auto-refresh interval', async () => {
    const onSave = jest.fn(async () => ({}));
    renderModal({ onSave, savedAutoRefreshMinutes: 10 });
    expect(screen.getByRole('radio', { name: '10 min' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(screen.getByTestId('nr1-InlineMessage').textContent).toMatch(
      /unsaved changes/i
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ autoRefreshMinutes: 0 })
    );
  });

  it('reflects a board that shows status history', () => {
    renderModal({ savedShowStatusHistory: true });
    expect(screen.getByLabelText('Show status history')).toBeChecked();
  });

  it('disables Save when the title is empty', () => {
    renderModal({ savedTitle: '' });
    expect(screen.getByText('Save')).toBeDisabled();
  });

  it('shows the unsaved-changes message only once a change is made', () => {
    renderModal();
    expect(screen.queryByTestId('nr1-InlineMessage')).toBeNull();

    fireEvent.click(screen.getByLabelText('Hide unacknowledged count'));
    expect(screen.getByTestId('nr1-InlineMessage').textContent).toMatch(
      /unsaved changes/i
    );
  });

  it('does not close and surfaces an error when onSave fails', async () => {
    const onSave = jest.fn(async () => ({ error: new Error('boom') }));
    const setIsSettingsModalOpen = jest.fn();
    renderModal({ onSave, setIsSettingsModalOpen });
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(setIsSettingsModalOpen).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('alert').textContent).toMatch(/boom/);
  });

  it('closes the modal when Cancel is clicked', () => {
    const setIsSettingsModalOpen = jest.fn();
    renderModal({ setIsSettingsModalOpen });
    fireEvent.click(within(settingsPanel()).getByText('Cancel'));
    expect(setIsSettingsModalOpen).toHaveBeenCalledWith(false);
  });

  it('slides to the confirmation panel and back on Delete / Cancel', () => {
    renderModal();
    const slider = document.querySelector('.settings-slider');
    expect(slider.className).not.toMatch(/show-confirm/);

    clickDeleteTrigger();
    expect(slider.className).toMatch(/show-confirm/);
    expect(screen.getByText('Delete board?')).toBeInTheDocument();

    // The confirmation panel's own Cancel returns to the settings panel.
    fireEvent.click(within(confirmPanel()).getByText('Cancel'));
    expect(slider.className).not.toMatch(/show-confirm/);
  });

  it('calls onDelete when deletion is confirmed', async () => {
    const onDelete = jest.fn(async () => ({}));
    renderModal({ onDelete });
    clickDeleteTrigger();
    await act(async () => {
      clickDeleteConfirm();
    });
    expect(onDelete).toHaveBeenCalled();
  });

  it('surfaces an error when deletion fails', async () => {
    const onDelete = jest.fn(async () => ({ error: new Error('nope') }));
    renderModal({ onDelete });
    clickDeleteTrigger();
    await act(async () => {
      clickDeleteConfirm();
    });
    expect(screen.getByRole('alert').textContent).toMatch(/nope/);
  });

  it('names the current default board in the description when it is not this board', () => {
    renderModal({ otherDefaultBoardTitle: 'Payments' });
    const description = screen
      .getByLabelText('Set as default board')
      .closest('label')
      .querySelector('[data-testid="nr1-Switch-description"]');
    expect(description.textContent).toMatch(/Current default board: Payments/);
  });

  it('omits the current-default callout when this board is already the default', () => {
    renderModal({ savedIsDefault: true, otherDefaultBoardTitle: null });
    const description = screen
      .getByLabelText('Set as default board')
      .closest('label')
      .querySelector('[data-testid="nr1-Switch-description"]');
    expect(description.textContent).not.toMatch(/Current default board/);
  });

  it('toggling default marks unsaved changes and Save calls onSetDefault', async () => {
    const onSave = jest.fn(async () => ({}));
    const onSetDefault = jest.fn(async () => ({}));
    renderModal({ onSave, onSetDefault });

    fireEvent.click(screen.getByLabelText('Set as default board'));
    expect(screen.getByTestId('nr1-InlineMessage').textContent).toMatch(
      /unsaved changes/i
    );

    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });

    expect(onSetDefault).toHaveBeenCalledWith(true);
  });

  it('does not call onSetDefault when the default toggle is untouched', async () => {
    const onSave = jest.fn(async () => ({}));
    const onSetDefault = jest.fn(async () => ({}));
    renderModal({ onSave, onSetDefault });

    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });

    expect(onSetDefault).not.toHaveBeenCalled();
  });

  it('does not close and surfaces an error when onSetDefault fails', async () => {
    const onSave = jest.fn(async () => ({}));
    const onSetDefault = jest.fn(async () => ({ error: new Error('taken') }));
    const setIsSettingsModalOpen = jest.fn();
    renderModal({ onSave, onSetDefault, setIsSettingsModalOpen });

    fireEvent.click(screen.getByLabelText('Set as default board'));
    await act(async () => {
      fireEvent.click(screen.getByText('Save'));
    });

    expect(setIsSettingsModalOpen).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('alert').textContent).toMatch(/taken/);
  });
});
