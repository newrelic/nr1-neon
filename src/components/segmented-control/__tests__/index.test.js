import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import SegmentedControl from '../index';

const OPTIONS = [
  { value: 6, label: '6 hours' },
  { value: 24, label: '24 hours' },
];

describe('SegmentedControl', () => {
  it('marks the selected option', () => {
    render(
      <SegmentedControl options={OPTIONS} value={24} ariaLabel="Period" />
    );
    expect(
      screen.getByRole('radiogroup', { name: 'Period' })
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '24 hours' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByRole('radio', { name: '24 hours' })).toHaveClass(
      'is-selected'
    );
    expect(screen.getByRole('radio', { name: '6 hours' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
  });

  it('calls onChange with the clicked option value', () => {
    const onChange = jest.fn();
    render(
      <SegmentedControl options={OPTIONS} value={6} onChange={onChange} />
    );
    fireEvent.click(screen.getByRole('radio', { name: '24 hours' }));
    expect(onChange).toHaveBeenCalledWith(24);
  });
});
