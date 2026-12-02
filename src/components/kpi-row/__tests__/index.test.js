import React from 'react';
import { render } from '@testing-library/react';

import KpiRow from '../index';

const thresholds = { direction: 'above', warning: 1, critical: 5 };

describe('KpiRow', () => {
  it('renders a plain value when no threshold is breached', () => {
    const { container } = render(
      <KpiRow kpi={{ label: 'Error rate', value: 0.5, thresholds }} />
    );
    const value = container.querySelector('.value');
    expect(value).not.toHaveClass('warning');
    expect(value).not.toHaveClass('critical');
    expect(value).not.toHaveAttribute('title');
  });

  it('highlights a breached value with severity class, icon and tooltip', () => {
    const { container } = render(
      <KpiRow kpi={{ label: 'Error rate', value: 6.4, thresholds }} />
    );
    const value = container.querySelector('.value');
    expect(value).toHaveClass('critical');
    expect(value).toHaveAttribute('title', 'Critical: ≥ 5');
    expect(value.querySelector('.severity-icon')).not.toBeNull();
  });

  it('colors the delta by tone, respecting the threshold direction', () => {
    const { container, rerender } = render(
      <KpiRow kpi={{ label: 'Throughput', value: 12, compareValue: 10 }} />
    );
    expect(container.querySelector('.delta')).toHaveClass('up', 'good');

    rerender(
      <KpiRow
        kpi={{ label: 'Error rate', value: 0.6, compareValue: 0.5, thresholds }}
      />
    );
    expect(container.querySelector('.delta')).toHaveClass('up', 'bad');
  });
});
